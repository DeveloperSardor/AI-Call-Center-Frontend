"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  ShoppingCart,
  CreditCard,
  History,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  RealtimeClient,
  createRealtimeSession,
  API_BASE_URL,
} from "../lib/realtime";

export default function Home() {
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [transcript, setTranscript] = useState<
    { type: "user" | "ai" | "system" | "error"; text: string }[]
  >([]);
  const [isAiTalking, setIsAiTalking] = useState(false);

  const clientRef = useRef<RealtimeClient | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [transcript]);

  const addTranscript = (
    type: "user" | "ai" | "system" | "error",
    text: string,
  ) => {
    setTranscript((prev) => [...prev, { type, text }]);
  };

  const handleToolCall = async (name: string, args: any) => {
    addTranscript("system", `Bajarilmoqda: ${name}...`);

    try {
      let endpoint = "";
      if (name === "get_order_status")
        endpoint = `/tools/order-status/${args.order_id}`;
      if (name === "get_payment_status")
        endpoint = `/tools/payment-status/${args.order_id}`;
      if (name === "get_user_orders")
        endpoint = `/tools/user-orders/${args.user_id}`;

      const response = await fetch(`${API_BASE_URL}${endpoint}`);
      if (!response.ok) throw new Error("Tool call failed");

      const data = await response.json();
      return data;
    } catch (err) {
      console.error("Tool error:", err);
      return { error: "Ma'lumot topilmadi" };
    }
  };

  const toggleConnection = async () => {
    if (isConnected) {
      clientRef.current?.disconnect();
      setIsConnected(false);
      addTranscript("system", "Aloqa tugatildi.");
      return;
    }

    try {
      setIsConnecting(true);
      addTranscript("system", "Session yaratilmoqda...");

      const session = await createRealtimeSession();
      const ephemeralToken = session.client_secret.value;

      const client = new RealtimeClient((event) => {
        console.log("Event received in UI:", event);

        // 1. Text Response handling
        if (event.type === "response.audio_transcript.done") {
          addTranscript("ai", event.transcript);
        }

        // 2. User Speech handling
        if (
          event.type === "conversation.item.input_audio_transcription.completed"
        ) {
          addTranscript("user", event.transcript);
        }

        // 3. Error handling from OpenAI
        if (event.type === "error") {
          addTranscript(
            "error",
            `OpenAI xatosi: ${event.error?.message || "Noma'lum xato"}`,
          );
        }

        if (
          event.type === "conversation.item.input_audio_transcription.failed"
        ) {
          console.error("Transcription failed:", event.error);
          // addTranscript('error', 'Ovozni tushunib bo\'lmadi. Qayta urinib ko\'ring.');
        }

        // 4. Response handling for debug
        if (
          event.type === "response.done" &&
          event.response?.status === "failed"
        ) {
          addTranscript(
            "error",
            `Javob xatosi: ${event.response?.status_details?.error?.message}`,
          );
        }

        // 5. Visual indicators
        if (event.type === "response.audio.delta") {
          setIsAiTalking(true);
        }
        if (
          event.type === "response.audio.done" ||
          event.type === "response.done"
        ) {
          setTimeout(() => setIsAiTalking(false), 300);
        }
      }, handleToolCall);

      await client.connect(ephemeralToken);

      clientRef.current = client;
      setIsConnected(true);
      addTranscript("system", "AI Support tayyor. Gapirishingiz mumkin!");
    } catch (err: any) {
      console.error("Connection error:", err);
      addTranscript(
        "error",
        `Ulanishda xato: ${err.message || "Serverga ulanib bo'lmadi"}`,
      );
    } finally {
      setIsConnecting(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-50 font-sans selection:bg-indigo-500/30">
      <div className="max-w-4xl mx-auto px-6 py-12">
        {/* Header */}
        <header className="flex flex-col items-center mb-16 text-center">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-20 h-20 bg-indigo-600 rounded-3xl flex items-center justify-center mb-6 shadow-2xl shadow-indigo-500/20"
          >
            <Phone className="w-10 h-10 text-white" />
          </motion.div>
          <h1 className="text-5xl font-extrabold tracking-tight mb-4 bg-clip-text text-transparent bg-gradient-to-r from-indigo-300 via-slate-100 to-indigo-300">
            AI Call Center
          </h1>
          <p className="text-slate-400 text-lg max-w-xl">
            Real-time ovozli yordamchi. Buyurtma holati va to'lovlarni ovoz
            orqali tekshiring.
          </p>
        </header>

        {/* Main Interface */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Controls */}
          <section className="lg:col-span-1 space-y-8">
            <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-8 backdrop-blur-xl">
              <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                <div
                  className={`w-2 h-2 rounded-full ${isConnected ? "bg-green-500 animate-pulse" : "bg-slate-700"}`}
                />
                Holat
              </h2>

              <div className="flex flex-col items-center gap-6">
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={toggleConnection}
                  disabled={isConnecting}
                  className={`
                    w-32 h-32 rounded-full flex items-center justify-center transition-all duration-300
                    ${
                      isConnected
                        ? "bg-rose-500 shadow-lg shadow-rose-500/25"
                        : "bg-indigo-600 shadow-lg shadow-indigo-500/25"
                    }
                    ${isConnecting && "opacity-50 cursor-not-allowed"}
                  `}
                >
                  {isConnecting ? (
                    <Loader2 className="w-12 h-12 text-white animate-spin" />
                  ) : isConnected ? (
                    <Mic className="w-12 h-12 text-white" />
                  ) : (
                    <Phone className="w-12 h-12 text-white" />
                  )}
                </motion.button>

                <div className="text-center">
                  <p
                    className={`text-lg font-medium mb-1 ${isConnected ? "text-rose-400" : "text-indigo-400"}`}
                  >
                    {isConnected ? "Aloqani uzish" : "Bog'lanish"}
                  </p>
                  <p className="text-sm text-slate-500">
                    {isConnected ? "Muloqot ketmoqda..." : "Tayyor"}
                  </p>
                </div>
              </div>

              {isConnected && (
                <div className="mt-8 flex justify-center gap-1.5 h-12 items-center">
                  {[...Array(8)].map((_, i) => (
                    <motion.div
                      key={i}
                      animate={{
                        height: isAiTalking
                          ? [10, 48, 12, 40, 10]
                          : [10, 15, 10],
                        opacity: isAiTalking ? 1 : 0.3,
                      }}
                      transition={{
                        duration: 0.6,
                        repeat: Infinity,
                        delay: i * 0.08,
                      }}
                      className="w-1.5 bg-indigo-500 rounded-full"
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Quick Info */}
            <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-8 backdrop-blur-xl">
              <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-widest mb-4">
                Demo Akkauntlar
              </h3>
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400 text-xs font-bold">
                    A
                  </div>
                  <div>
                    <p className="text-sm font-medium">Ali (ID: 1)</p>
                    <p className="text-xs text-slate-500">
                      Buyurtmalar: 1001, 1002
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400 text-xs font-bold">
                    V
                  </div>
                  <div>
                    <p className="text-sm font-medium">Vali (ID: 2)</p>
                    <p className="text-xs text-slate-500">Buyurtma: 1003</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Transcript Console */}
          <section className="lg:col-span-2">
            <div className="bg-slate-900/50 border border-slate-800 rounded-3xl flex flex-col h-[600px] overflow-hidden backdrop-blur-xl">
              <div className="px-8 py-6 border-b border-slate-800 flex items-center justify-between">
                <h2 className="text-xl font-bold italic font-mono tracking-tighter">
                  TRANSCRIPT_LOG
                </h2>
                <div className="flex gap-2">
                  <div className="w-3 h-3 rounded-full bg-slate-800" />
                  <div className="w-3 h-3 rounded-full bg-slate-800" />
                  <div className="w-3 h-3 rounded-full bg-rose-500/50" />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-8 space-y-6 scrollbar-hide">
                <AnimatePresence initial={false}>
                  {transcript.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center text-slate-600 space-y-4">
                      <ShoppingCardIcon className="w-16 h-16 opacity-10" />
                      <p className="text-sm">
                        Aloqa boshlanishi bilan bu yerda muloqot ko'rinadi
                      </p>
                    </div>
                  )}
                  {transcript.map((item, idx) => (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex ${item.type === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`
                        max-w-[85%] px-5 py-3 rounded-2xl text-sm leading-relaxed shadow-sm
                        ${
                          item.type === "user"
                            ? "bg-indigo-600 text-white rounded-tr-none"
                            : item.type === "ai"
                              ? "bg-slate-800 text-slate-200 rounded-tl-none border border-slate-700"
                              : item.type === "error"
                                ? "bg-rose-500/10 text-rose-400 border border-rose-500/20 w-full text-center"
                                : "bg-indigo-500/5 text-indigo-400/60 text-xs font-mono w-full text-center py-2 italic"
                        }
                      `}
                      >
                        {item.type === "error" && (
                          <AlertCircle className="w-4 h-4 inline mr-2 mb-1" />
                        )}
                        {item.text}
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
                <div ref={transcriptEndRef} />
              </div>

              <div className="p-4 bg-slate-900/80 border-t border-slate-800 flex justify-center gap-8">
                <div className="flex items-center gap-2 text-[10px] text-slate-500 uppercase tracking-widest">
                  <ShoppingCart className="w-3 h-3" /> Orders
                </div>
                <div className="flex items-center gap-2 text-[10px] text-slate-500 uppercase tracking-widest">
                  <CreditCard className="w-3 h-3" /> Payments
                </div>
                <div className="flex items-center gap-2 text-[10px] text-slate-500 uppercase tracking-widest">
                  <History className="w-3 h-3" /> Tools_V1
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

function ShoppingCardIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className={className}
    >
      <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </svg>
  );
}
