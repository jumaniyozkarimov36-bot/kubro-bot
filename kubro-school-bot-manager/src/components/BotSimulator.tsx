import React, { useState, useEffect, useRef } from "react";
import { Send, Phone, RefreshCw, Smartphone, Check, User, Info } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface Message {
  id: string;
  sender: "bot" | "user";
  text: string;
  replyMarkup?: {
    keyboard?: Array<Array<{ text: string; request_contact?: boolean }>>;
    remove_keyboard?: boolean;
  };
  timestamp: string;
}

export default function BotSimulator({ onRegistrationComplete }: { onRegistrationComplete: () => void }) {
  const [userId, setUserId] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("kubro_sim_user_id");
      if (saved) return saved;
      const newId = "user_" + Math.floor(Math.random() * 1000000);
      localStorage.setItem("kubro_sim_user_id", newId);
      return newId;
    }
    return "user_" + Math.floor(Math.random() * 1000000);
  });

  const [messages, setMessages] = useState<Message[]>(() => {
    if (typeof window !== "undefined") {
      const savedUid = localStorage.getItem("kubro_sim_user_id");
      if (savedUid) {
        const savedMsgs = localStorage.getItem(`kubro_sim_messages_${savedUid}`);
        if (savedMsgs) {
          try {
            return JSON.parse(savedMsgs);
          } catch (e) {}
        }
      }
    }
    return [
      {
        id: "1",
        sender: "bot",
        text: "Assalomu alaykum! 👋\n\nKubro School platformasiga xush kelibsiz.\n\nRo'yxatdan o'tishni boshlash uchun pastdagi tugmani bosing.",
        replyMarkup: {
          keyboard: [[{ text: "📝 Ro'yxatdan o'tish" }]],
        },
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }
    ];
  });

  const [inputText, setInputText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [keyboardButtons, setKeyboardButtons] = useState<Array<{ text: string; request_contact?: boolean }>>(() => {
    if (typeof window !== "undefined") {
      const savedUid = localStorage.getItem("kubro_sim_user_id");
      if (savedUid) {
        const savedBtns = localStorage.getItem(`kubro_sim_buttons_${savedUid}`);
        if (savedBtns) {
          try {
            return JSON.parse(savedBtns);
          } catch (e) {}
        }
      }
    }
    return [{ text: "📝 Ro'yxatdan o'tish" }];
  });

  const [showTextInput, setShowTextInput] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const savedUid = localStorage.getItem("kubro_sim_user_id");
      if (savedUid) {
        const savedInput = localStorage.getItem(`kubro_sim_show_input_${savedUid}`);
        if (savedInput !== null) {
          return savedInput === "true";
        }
      }
    }
    return false;
  });
  
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to the bottom of the chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  // Save simulator states to localStorage when they change
  useEffect(() => {
    if (typeof window !== "undefined" && userId) {
      localStorage.setItem(`kubro_sim_messages_${userId}`, JSON.stringify(messages));
    }
  }, [messages, userId]);

  useEffect(() => {
    if (typeof window !== "undefined" && userId) {
      localStorage.setItem(`kubro_sim_buttons_${userId}`, JSON.stringify(keyboardButtons));
    }
  }, [keyboardButtons, userId]);

  useEffect(() => {
    if (typeof window !== "undefined" && userId) {
      localStorage.setItem(`kubro_sim_show_input_${userId}`, String(showTextInput));
    }
  }, [showTextInput, userId]);

  // Check if this simulated user is already registered in the system
  useEffect(() => {
    const checkRegistrationStatus = async () => {
      try {
        const res = await fetch("/api/registrations");
        if (res.ok) {
          const regs = await res.json();
          const isReg = regs.some((r: any) => r.telegram_id === `sim_${userId}` || String(r.telegram_id) === `sim_${userId}`);
          if (isReg) {
            setMessages([
              {
                id: "already_reg",
                sender: "bot",
                text: "Siz avval ro'yxatdan o'tgansiz! Siz bilan Kubro School jamoamiz tez orada bog'lanadi.",
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              }
            ]);
            setKeyboardButtons([]);
            setShowTextInput(true);
          }
        }
      } catch (e) {
        console.error("Error checking registration status in simulator:", e);
      }
    };
    checkRegistrationStatus();
  }, [userId]);

  const handleSendMessage = async (textToSend: string, isContact = false, contactPhone = "") => {
    if (!textToSend.trim()) return;

    const userMsgId = Date.now().toString();
    const userTimestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    // 1. Add user message
    const userMsg: Message = {
      id: userMsgId,
      sender: "user",
      text: isContact ? `📞 Telefon ulashildi: ${contactPhone}` : textToSend,
      timestamp: userTimestamp,
    };
    
    setMessages(prev => [...prev, userMsg]);
    setInputText("");
    setIsTyping(true);

    try {
      // 2. Fetch answer from the simulation server
      const res = await fetch("/api/simulate-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          text: textToSend,
          isContact,
          contactPhone,
        }),
      });
      
      const data = await res.json();
      
      // Delay response slightly for natural typing feel
      setTimeout(() => {
        setIsTyping(false);
        
        const botMsgId = (Date.now() + 1).toString();
        const botTimestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        const botMsg: Message = {
          id: botMsgId,
          sender: "bot",
          text: data.replyText,
          replyMarkup: data.replyMarkup,
          timestamp: botTimestamp,
        };
        
        setMessages(prev => [...prev, botMsg]);
        
        // Handle reply markup keyboard settings
        if (data.replyMarkup && data.replyMarkup.keyboard) {
          // Flatten standard grids
          const buttons = data.replyMarkup.keyboard.flat();
          setKeyboardButtons(buttons);
          
          // Check if we should show standard text input or just buttons
          const hasContactBtn = buttons.some((b: any) => b.request_contact);
          if (hasContactBtn) {
            setShowTextInput(true); // Allow them to type number manually too
          } else {
            setShowTextInput(buttons.length === 0);
          }
        } else if (data.replyMarkup && data.replyMarkup.remove_keyboard) {
          setKeyboardButtons([]);
          setShowTextInput(true);
        } else {
          // Default to text inputs if no keyboard provided
          setKeyboardButtons([]);
          setShowTextInput(true);
        }

        // If completed state, trigger high level list update
        if (data.currentState === "COMPLETED") {
          onRegistrationComplete();
        }
      }, 750);

    } catch (err) {
      console.error(err);
      setIsTyping(false);
      setMessages(prev => [
        ...prev,
        {
          id: Date.now().toString(),
          sender: "bot",
          text: "⚠️ Simulyator xatoligi. Iltimos ulanishni tekshiring.",
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        }
      ]);
    }
  };

  const handleResetSimulator = () => {
    const newId = "user_" + Math.floor(Math.random() * 1000000);
    if (typeof window !== "undefined") {
      localStorage.setItem("kubro_sim_user_id", newId);
    }
    setUserId(newId);
    
    setMessages([
      {
        id: Date.now().toString(),
        sender: "bot",
        text: "Assalomu alaykum! 👋\n\nKubro School platformasiga xush kelibsiz.\n\nRo'yxatdan o'tishni boshlash uchun pastdagi tugmani bosing.",
        replyMarkup: {
          keyboard: [[{ text: "📝 Ro'yxatdan o'tish" }]],
        },
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }
    ]);
    setKeyboardButtons([{ text: "📝 Ro'yxatdan o'tish" }]);
    setShowTextInput(false);
    
    // Restart state on the server
    fetch("/api/simulate-message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: newId, text: "/start" }),
    });
  };

  const simulateContactSharing = () => {
    // Generate a simulated Uzbek phone number
    const randomDigits = Math.floor(1000000 + Math.random() * 9000000);
    const mockPhone = `+99890${randomDigits}`;
    handleSendMessage(mockPhone, true, mockPhone);
  };

  return (
    <div className="bg-white border border-[#e5e5df] rounded-3xl p-5 shadow-sm flex flex-col h-[580px]" id="bot-simulator">
      {/* Smartphone Bezel Wrapper */}
      <div className="flex-1 bg-[#eaeae0] rounded-[32px] border-[6px] border-[#2c2c2c] overflow-hidden shadow-inner flex flex-col relative">
        {/* Speaker notch */}
        <div className="h-4 bg-[#2c2c2c] w-1/3 absolute top-0 left-1/2 -translate-x-1/2 rounded-b-lg z-10" />

        {/* Device Header */}
        <div className="bg-[#5a5a40] px-4 pt-6 pb-3 border-b border-[#4a4a34] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <div className="h-9 w-9 bg-white/15 border border-white/20 rounded-full flex items-center justify-center font-serif font-bold text-white text-sm">
                K
              </div>
              <span className="absolute bottom-0 right-0 h-2.5 w-2.5 bg-[#4e6e50] border-2 border-[#5a5a40] rounded-full animate-pulse" />
            </div>
            <div>
              <h4 className="text-white font-serif font-bold text-xs leading-none">Kubro School Bot</h4>
              <span className="text-[#e2ece5] text-[10px] font-semibold block mt-1">sinov muhiti active</span>
            </div>
          </div>
          
          <button
            onClick={handleResetSimulator}
            className="p-1.5 text-[#e5e5df] hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer"
            title="Qayta yuklash (/start)"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {/* Message Screen */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="mx-auto max-w-[260px] bg-white/70 border border-[#e5e5df] rounded-2xl p-3 text-center text-[10px] text-[#5a5a40] flex gap-2 shadow-xs">
            <Info className="h-3.5 w-3.5 text-[#5a5a40] shrink-0 mt-0.5" />
            <span className="leading-relaxed font-medium">Bu simulyator orqali botni Telegramsiz tekshirishingiz mumkin. Kiritilgan ma'lumotlar chapdagi arizalar ruyxatiga tushadi.</span>
          </div>

          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-xs border ${
                    msg.sender === "user"
                      ? "bg-[#effdde] text-[#1a1a1a] rounded-tr-none border-[#d2ecd1]"
                      : "bg-white text-[#1a1a1a] rounded-tl-none border-[#e5e5df]"
                  }`}
                >
                  <p className="whitespace-pre-line font-medium">{msg.text}</p>
                  <span className="text-[9px] text-[#5a5a40]/60 block text-right mt-1.5 font-mono font-medium">
                    {msg.timestamp}
                  </span>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {isTyping && (
            <div className="flex items-center gap-1 bg-white border border-[#e5e5df] px-3.5 py-2.5 rounded-2xl rounded-tl-none max-w-[70px] shadow-xs">
              <span className="h-1.5 w-1.5 bg-[#5a5a40]/60 rounded-full animate-bounce" />
              <span className="h-1.5 w-1.5 bg-[#5a5a40]/60 rounded-full animate-bounce [animation-delay:0.2s]" />
              <span className="h-1.5 w-1.5 bg-[#5a5a40]/60 rounded-full animate-bounce [animation-delay:0.4s]" />
            </div>
          )}
          
          <div ref={chatEndRef} />
        </div>

        {/* Keyboard Panel */}
        <div className="bg-[#f5f5f0] p-3.5 border-t border-[#e5e5df] space-y-3 shrink-0">
          {/* Render Reply Keyboard Buttons */}
          {keyboardButtons.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {keyboardButtons.map((btn, index) => {
                if (btn.request_contact) {
                  return (
                    <button
                      key={index}
                      onClick={simulateContactSharing}
                      className="col-span-2 py-2 px-3 bg-[#eef2f6] hover:bg-[#e2e8f0] border border-[#d3e2f2] text-[#2c5282] font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#2c5282]" />
                      {btn.text}
                    </button>
                  );
                }

                return (
                  <button
                    key={index}
                    onClick={() => handleSendMessage(btn.text)}
                    className={`py-2 px-3 bg-white hover:bg-[#f9f9f5] text-[#1a1a1a] border border-[#e5e5df] font-bold text-xs rounded-xl transition truncate cursor-pointer shadow-xs ${
                      keyboardButtons.length === 1 ? "col-span-2" : ""
                    }`}
                  >
                    {btn.text}
                  </button>
                );
              })}
            </div>
          )}

          {/* Traditional text input footer */}
          {showTextInput && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (inputText.trim()) {
                  handleSendMessage(inputText);
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Xabar yozing..."
                className="flex-1 bg-white border border-[#d1d1c1] text-[#2c2c2c] rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-[#5a5a40] focus:ring-1 focus:ring-[#5a5a40] transition placeholder:text-gray-400"
              />
              <button
                type="submit"
                disabled={!inputText.trim()}
                className="p-2 bg-[#5a5a40] text-white rounded-xl hover:bg-[#6b6b52] transition disabled:opacity-40 disabled:hover:bg-[#5a5a40] cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
