export const API_BASE_URL = "http://localhost:3001/api";

export async function createRealtimeSession() {
  const response = await fetch(`${API_BASE_URL}/realtime/session`, {
    method: "POST",
  });

  if (!response.ok) {
    const err = await response.json();
    console.error("Session Error:", err);
    throw new Error("Failed to create session");
  }

  return await response.json();
}

export type RealtimeEvent = {
  type: string;
  [key: string]: any;
};

export class RealtimeClient {
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private audioStream: MediaStream | null = null;
  private onEvent: (event: RealtimeEvent) => void;
  private onToolCall: (name: string, args: any) => Promise<any>;

  constructor(
    onEvent: (event: RealtimeEvent) => void,
    onToolCall: (name: string, args: any) => Promise<any>,
  ) {
    this.onEvent = onEvent;
    this.onToolCall = onToolCall;
  }

  async connect(ephemeralToken: string) {
    console.log("Connecting to OpenAI Realtime...");

    // 1. Create peer connection
    this.pc = new RTCPeerConnection();

    // 2. Play remote audio
    const audioEl = document.createElement("audio");
    audioEl.autoplay = true;
    // Add to body hidden so it plays in background
    audioEl.style.display = "none";
    document.body.appendChild(audioEl);

    this.pc.ontrack = (e) => {
      console.log("Received remote audio track");
      audioEl.srcObject = e.streams[0];
    };

    // 3. Add local audio (user mic)
    try {
      console.log("Requesting microphone access...");
      const ms = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.audioStream = ms;
      this.pc.addTrack(ms.getTracks()[0]);
    } catch (err) {
      console.error("Microphone error:", err);
      throw err;
    }

    // 4. Set up data channel
    this.dc = this.pc.createDataChannel("oai-events");
    this.dc.addEventListener("open", () => {
      console.log("Data channel opened");
      // Initially trigger a friendly greeting
      this.send({ type: "response.create" });
    });

    this.dc.addEventListener("message", async (e) => {
      try {
        const event = JSON.parse(e.data);
        this.onEvent(event);

        // Handle tool calls
        if (event.type === "response.done" && event.response?.output) {
          for (const output of event.response.output) {
            if (output.type === "function_call") {
              const { name, arguments: argsJson, call_id } = output;
              const args = JSON.parse(argsJson);

              console.log(`AI calling tool: ${name}`, args);
              const result = await this.onToolCall(name, args);

              this.send({
                type: "conversation.item.create",
                item: {
                  type: "function_call_output",
                  call_id,
                  output: JSON.stringify(result),
                },
              });

              this.send({ type: "response.create" });
            }
          }
        }
      } catch (err) {
        console.error("Error handling event message:", err);
      }
    });

    // 5. Create offer
    console.log("Creating WebRTC offer...");
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);

    // 6. Send offer to OpenAI
    const baseUrl = "https://api.openai.com/v1/realtime";
    const model = "gpt-4o-mini-realtime-preview";

    console.log("Sending SDP offer to OpenAI...");
    const sdpResponse = await fetch(`${baseUrl}?model=${model}`, {
      method: "POST",
      body: offer.sdp,
      headers: {
        Authorization: `Bearer ${ephemeralToken}`,
        "Content-Type": "application/sdp",
      },
    });

    if (!sdpResponse.ok) {
      const errText = await sdpResponse.text();
      console.error("OpenAI WebRTC Error:", errText);
      throw new Error(`OpenAI SDP Error: ${sdpResponse.status}`);
    }

    // 7. Set answer
    const answerSdp = await sdpResponse.text();
    console.log("Received SDP answer from OpenAI");
    const answer: RTCSessionDescriptionInit = {
      type: "answer",
      sdp: answerSdp,
    };
    await this.pc.setRemoteDescription(answer);
    console.log("Connection established successfully!");
  }

  send(event: RealtimeEvent) {
    if (this.dc && this.dc.readyState === "open") {
      this.dc.send(JSON.stringify(event));
    } else {
      console.warn("Cannot send event, data channel is not open", event);
    }
  }

  disconnect() {
    if (this.audioStream) {
      this.audioStream.getTracks().forEach((track) => track.stop());
    }
    if (this.pc) {
      this.pc.close();
    }
    this.pc = null;
    this.dc = null;
    console.log("Disconnected.");
  }
}
