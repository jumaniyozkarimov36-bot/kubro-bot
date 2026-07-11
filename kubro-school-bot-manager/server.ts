import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { initializeApp } from "firebase/app";
import { 
  getFirestore, 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  deleteDoc,
  writeBatch 
} from "firebase/firestore";
import { REGIONS_DATA } from "./src/data/regions";

// Load environment variables
dotenv.config();

const PORT = 3000;
const app = express();

app.use(express.json());

// Ensure data folder exists
const DATA_DIR = path.join(process.cwd(), "data");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const REG_FILE = path.join(DATA_DIR, "registrations.json");
const CONFIG_FILE = path.join(DATA_DIR, "config.json");

// Helper to read/write registrations
interface Registration {
  id: number;
  telegram_id?: string | number;
  username?: string;
  displayName: string;
  school_type: string;
  school_name: string;
  region: string;
  district: string;
  phone: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  created_at: string;
  source: "telegram" | "simulator";
}

// Initialize Firebase Client SDK on server side to bypass Service Account project access restrictions
let firestoreDb: any = null;
try {
  const firebaseConfigPath = path.join(process.cwd(), "firebase-applet-config.json");
  let fbConfig: any = null;

  if (fs.existsSync(firebaseConfigPath)) {
    fbConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, "utf-8"));
  } else if (process.env.FIREBASE_CONFIG) {
    try {
      fbConfig = JSON.parse(process.env.FIREBASE_CONFIG);
      console.log("Firebase config loaded successfully from process.env.FIREBASE_CONFIG");
    } catch (err: any) {
      console.error("Failed to parse process.env.FIREBASE_CONFIG:", err);
    }
  }

  if (fbConfig) {
    const fbApp = initializeApp({
      apiKey: fbConfig.apiKey,
      authDomain: fbConfig.authDomain,
      projectId: fbConfig.projectId,
      storageBucket: fbConfig.storageBucket,
      messagingSenderId: fbConfig.messagingSenderId,
      appId: fbConfig.appId,
    });
    firestoreDb = getFirestore(fbApp, fbConfig.firestoreDatabaseId);
    console.log("Firebase Web SDK initialized on server-side with project ID:", fbConfig.projectId, "and database ID:", fbConfig.firestoreDatabaseId);
  } else {
    console.warn("Firebase configuration not found (neither firebase-applet-config.json nor process.env.FIREBASE_CONFIG), falling back to local file storage");
  }
} catch (e: any) {
  console.error("Failed to initialize Firebase Web SDK on server-side:", e);
}

async function readRegistrations(): Promise<Registration[]> {
  // Read local file as fallback/base
  let localRegs: Registration[] = [];
  if (fs.existsSync(REG_FILE)) {
    try {
      localRegs = JSON.parse(fs.readFileSync(REG_FILE, "utf-8"));
    } catch (e) {}
  }
  
  if (!firestoreDb) {
    return localRegs;
  }
  
  try {
    const snapshot = await getDocs(collection(firestoreDb, "registrations"));
    const firestoreRegs: Registration[] = [];
    const corruptedRegsToFix: any[] = [];
    const junkDocsToDelete: string[] = [];

    snapshot.forEach((docSnap: any) => {
      const data = docSnap.data();
      const docId = docSnap.id;
      
      // Determine if this is a real registration or a test/junk document
      const isRealRegistration = data && (data.displayName || data.phone || data.school_name || data.telegram_id);
      
      if (isRealRegistration) {
        if (typeof data.id === "number" && !isNaN(data.id)) {
          firestoreRegs.push(data as Registration);
        } else {
          // It's a real registration but missing a valid numeric ID
          corruptedRegsToFix.push({ docId, data });
        }
      } else {
        // It's a test/junk document from testing or external sources, should be cleaned up
        junkDocsToDelete.push(docId);
      }
    });

    // Delete junk/test documents from Firestore to keep the database completely clean
    for (const docId of junkDocsToDelete) {
      try {
        await deleteDoc(doc(firestoreDb, "registrations", docId));
        console.log(`Cleaned up junk document from Firestore: ${docId}`);
      } catch (err) {
        console.warn(`Could not delete junk document ${docId}:`, err);
      }
    }

    // Fix any corrupted registrations by assigning them valid unique IDs
    if (corruptedRegsToFix.length > 0) {
      console.log(`Found ${corruptedRegsToFix.length} registrations with invalid/null IDs. Fixing...`);
      let nextId = firestoreRegs.length > 0 ? Math.max(...firestoreRegs.map(r => r.id)) + 1 : 1;
      
      for (const item of corruptedRegsToFix) {
        const fixedReg: Registration = {
          ...item.data,
          id: nextId
        };
        // Save back with correct numeric ID
        const newDocRef = doc(firestoreDb, "registrations", `reg_${nextId}`);
        await setDoc(newDocRef, fixedReg);
        
        // Delete the old corrupted doc if it has a different ID/name to prevent duplicates
        if (item.docId !== `reg_${nextId}`) {
          try {
            await deleteDoc(doc(firestoreDb, "registrations", item.docId));
            console.log(`Deleted obsolete corrupted document: ${item.docId}`);
          } catch (err) {
            console.warn(`Could not delete obsolete document ${item.docId}:`, err);
          }
        }
        
        firestoreRegs.push(fixedReg);
        nextId++;
      }
    }
    
    // Sort by id ascending
    firestoreRegs.sort((a, b) => a.id - b.id);
    
    // Sync local to Firestore if needed (e.g., initial migration)
    if (localRegs.length > firestoreRegs.length) {
      console.log("Local registrations has more data. Syncing with Firestore...");
      for (const reg of localRegs) {
        if (typeof reg.id === "number" && !isNaN(reg.id)) {
          const exists = firestoreRegs.some(r => r.id === reg.id);
          if (!exists) {
            const docRef = doc(firestoreDb, "registrations", `reg_${reg.id}`);
            await setDoc(docRef, reg);
            firestoreRegs.push(reg);
          }
        }
      }
      firestoreRegs.sort((a, b) => a.id - b.id);
    }
    
    return firestoreRegs;
  } catch (e: any) {
    console.log("Firestore read error:", e.message || e);
    return localRegs;
  }
}

async function writeRegistrations(data: Registration[]) {
  // 1. Write to local file as backup
  fs.writeFileSync(REG_FILE, JSON.stringify(data, null, 2), "utf-8");
  
  // 2. Write to Firestore
  if (!firestoreDb) return;
  try {
    const batch = writeBatch(firestoreDb);
    for (const reg of data) {
      const docRef = doc(firestoreDb, "registrations", `reg_${reg.id}`);
      batch.set(docRef, reg);
    }
    await batch.commit();
    console.log(`Saved ${data.length} registrations to Firestore`);
  } catch (e: any) {
    console.log("Firestore write error:", e.message || e);
  }
}

// Helper to read/write config
interface BotConfig {
  botToken: string;
  adminChatId: string;
  channelUrl: string;
  isBotRunning: boolean;
}

const DEFAULT_CONFIG: BotConfig = {
  botToken: "8903255554:AAHwiRKBGOEIsYJ7arxWmq7_zdcoa2VDdeQ",
  adminChatId: "KubroSchool",
  channelUrl: "https://t.me/KubroSchool",
  isBotRunning: true,
};

let cachedConfig: BotConfig | null = null;

async function readConfig(): Promise<BotConfig> {
  if (cachedConfig) {
    return cachedConfig;
  }
  
  let localConfig = DEFAULT_CONFIG;
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      localConfig = { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8")) };
    } catch (e) {}
  }
  
  if (!firestoreDb) {
    cachedConfig = localConfig;
    return localConfig;
  }
  
  try {
    const docRef = doc(firestoreDb, "config", "bot_config");
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      cachedConfig = { ...localConfig, ...docSnap.data() as BotConfig };
      return cachedConfig;
    } else {
      await setDoc(docRef, localConfig);
      cachedConfig = localConfig;
      return localConfig;
    }
  } catch (e) {
    console.error("Error reading config from Firestore:", e);
    cachedConfig = localConfig;
    return localConfig;
  }
}

async function writeConfig(config: BotConfig) {
  cachedConfig = config;
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), "utf-8");
  
  if (!firestoreDb) return;
  try {
    const docRef = doc(firestoreDb, "config", "bot_config");
    await setDoc(docRef, config);
    console.log("Saved config to Firestore successfully");
  } catch (e) {
    console.error("Error writing config to Firestore:", e);
  }
}

// Session state for FSM
interface Session {
  userId: string | number;
  state: "START" | "CHOOSE_SCHOOL_TYPE" | "ENTER_SCHOOL_NAME" | "CHOOSE_REGION" | "CHOOSE_DISTRICT" | "ENTER_PHONE" | "CONFIRMATION" | "COMPLETED";
  schoolType?: string;
  schoolName?: string;
  region?: string;
  district?: string;
  phone?: string;
  username?: string;
  displayName?: string;
  isSimulated?: boolean;
}

const SESS_FILE = path.join(DATA_DIR, "sessions.json");

function readSessions(): Map<string, Session> {
  const map = new Map<string, Session>();
  if (!fs.existsSync(SESS_FILE)) {
    return map;
  }
  try {
    const data = JSON.parse(fs.readFileSync(SESS_FILE, "utf-8"));
    for (const [key, val] of Object.entries(data)) {
      map.set(key, val as Session);
    }
  } catch (e) {
    // Ignore error
  }
  return map;
}

function writeSessions(map: Map<string, Session>) {
  try {
    const obj: Record<string, Session> = {};
    for (const [key, val] of map.entries()) {
      obj[key] = val;
    }
    fs.writeFileSync(SESS_FILE, JSON.stringify(obj, null, 2), "utf-8");
  } catch (e) {
    // Ignore error
  }
}

const sessions = readSessions();

// Standard state machine transition logic
function handleUserMessage(session: Session, text: string, isContact?: boolean, contactPhone?: string): { replyText: string; replyMarkup?: any } {
  const normalizedText = text ? text.trim() : "";
  
  if (normalizedText === "/start") {
    session.state = "START";
    return {
      replyText: "Assalomu alaykum! 👋\n\nKubro School platformasiga xush kelibsiz.\n\nRo'yxatdan o'tishni boshlash uchun pastdagi tugmani bosing.",
      replyMarkup: {
        keyboard: [[{ text: "📝 Ro'yxatdan o'tish" }]],
        resize_keyboard: true,
        one_time_keyboard: true
      }
    };
  }
  
  switch (session.state) {
    case "START":
      if (normalizedText === "📝 Ro'yxatdan o'tish") {
        session.state = "CHOOSE_SCHOOL_TYPE";
        return {
          replyText: "Kubro School arizasini to'ldirishni boshlaymiz.\n\nMaktab turini tanlang:",
          replyMarkup: {
            keyboard: [
              [{ text: "🏫 Davlat maktabi" }, { text: "🏢 Xususiy maktab" }]
            ],
            resize_keyboard: true,
            one_time_keyboard: true
          }
        };
      } else {
        return {
          replyText: "Iltimos, boshlash uchun '📝 Ro'yxatdan o'tish' tugmasini bosing.",
          replyMarkup: {
            keyboard: [[{ text: "📝 Ro'yxatdan o'tish" }]],
            resize_keyboard: true,
            one_time_keyboard: true
          }
        };
      }
      
    case "CHOOSE_SCHOOL_TYPE":
      if (normalizedText === "🏫 Davlat maktabi" || normalizedText === "🏢 Xususiy maktab") {
        session.schoolType = normalizedText;
        session.state = "ENTER_SCHOOL_NAME";
        return {
          replyText: "Maktab nomini kiriting:",
          replyMarkup: { remove_keyboard: true }
        };
      } else {
        return {
          replyText: "Iltimos, quyidagi maktab turlaridan birini tanlang:",
          replyMarkup: {
            keyboard: [
              [{ text: "🏫 Davlat maktabi" }, { text: "🏢 Xususiy maktab" }]
            ],
            resize_keyboard: true,
            one_time_keyboard: true
          }
        };
      }
      
    case "ENTER_SCHOOL_NAME":
      if (normalizedText.length < 2) {
        return { replyText: "Iltimos, maktab nomini to'g'ri kiriting (kamida 2 ta belgi):" };
      }
      session.schoolName = normalizedText;
      session.state = "CHOOSE_REGION";
      
      const regionButtons = REGIONS_DATA.map(r => ({ text: r.name }));
      const keyboardRows = [];
      for (let i = 0; i < regionButtons.length; i += 2) {
        keyboardRows.push(regionButtons.slice(i, i + 2));
      }
      
      return {
        replyText: "Viloyatingizni tanlang:",
        replyMarkup: {
          keyboard: keyboardRows,
          resize_keyboard: true
        }
      };
      
    case "CHOOSE_REGION":
      const matchedRegion = REGIONS_DATA.find(r => r.name === normalizedText);
      if (!matchedRegion) {
        const rButtons = REGIONS_DATA.map(r => ({ text: r.name }));
        const kRows = [];
        for (let i = 0; i < rButtons.length; i += 2) {
          kRows.push(rButtons.slice(i, i + 2));
        }
        return {
          replyText: "Iltimos, viloyatni quyidagi ro'yxatdan tanlang:",
          replyMarkup: {
            keyboard: kRows,
            resize_keyboard: true
          }
        };
      }
      session.region = matchedRegion.name;
      session.state = "CHOOSE_DISTRICT";
      
      const districtButtons = matchedRegion.districts.map(d => ({ text: d }));
      const dRows = [];
      for (let i = 0; i < districtButtons.length; i += 2) {
        dRows.push(districtButtons.slice(i, i + 2));
      }
      
      return {
        replyText: `${matchedRegion.name} tumanini tanlang:`,
        replyMarkup: {
          keyboard: dRows,
          resize_keyboard: true
        }
      };
      
    case "CHOOSE_DISTRICT":
      const regionObj = REGIONS_DATA.find(r => r.name === session.region);
      if (!regionObj || !regionObj.districts.includes(normalizedText)) {
        const districts = regionObj ? regionObj.districts : [];
        const dButtons = districts.map(d => ({ text: d }));
        const dR = [];
        for (let i = 0; i < dButtons.length; i += 2) {
          dR.push(dButtons.slice(i, i + 2));
        }
        return {
          replyText: "Iltimos, tumaningizni tugma orqali tanlang:",
          replyMarkup: {
            keyboard: dR,
            resize_keyboard: true
          }
        };
      }
      session.district = normalizedText;
      session.state = "ENTER_PHONE";
      return {
        replyText: "Telefon raqamingizni yuboring (Tugmani bosing yoki +998XXXXXXXXX formatida kiriting):",
        replyMarkup: {
          keyboard: [[{ text: "📞 Telefon raqamini yuborish", request_contact: true }]],
          resize_keyboard: true,
          one_time_keyboard: true
        }
      };
      
    case "ENTER_PHONE":
      let phoneVal = "";
      if (isContact && contactPhone) {
        phoneVal = contactPhone;
      } else {
        const phoneDigits = normalizedText.replace(/[^\d+]/g, "");
        if (phoneDigits.length < 7) {
          return {
            replyText: "Iltimos, telefon raqamingizni to'g'ri kiriting (masalan, +998901234567):",
            replyMarkup: {
              keyboard: [[{ text: "📞 Telefon raqamini yuborish", request_contact: true }]],
              resize_keyboard: true,
              one_time_keyboard: true
            }
          };
        }
        phoneVal = phoneDigits;
      }
      
      if (!phoneVal.startsWith("+") && phoneVal.match(/^\d+$/)) {
        phoneVal = "+" + phoneVal;
      }
      
      session.phone = phoneVal;
      session.state = "CONFIRMATION";
      
      const summaryText = `📋 Arizangiz ma'lumotlari:\n\n🏫 Maktab turi: ${session.schoolType}\n🏢 Maktab nomi: ${session.schoolName}\n📍 Viloyat: ${session.region}\n📍 Tuman: ${session.district}\n📞 Telefon: ${session.phone}\n\nMa'lumotlar to'g'rimi?`;
      
      return {
        replyText: summaryText,
        replyMarkup: {
          keyboard: [
            [{ text: "✅ Tasdiqlash" }, { text: "✏️ Qayta tahrirlash" }]
          ],
          resize_keyboard: true,
          one_time_keyboard: true
        }
      };
      
    case "CONFIRMATION":
      if (normalizedText === "✏️ Qayta tahrirlash") {
        session.state = "CHOOSE_SCHOOL_TYPE";
        return {
          replyText: "Qaytadan kiritish. Maktab turini tanlang:",
          replyMarkup: {
            keyboard: [
              [{ text: "🏫 Davlat maktabi" }, { text: "🏢 Xususiy maktab" }]
            ],
            resize_keyboard: true,
            one_time_keyboard: true
          }
        };
      } else if (normalizedText === "✅ Tasdiqlash") {
        session.state = "COMPLETED";
        return {
          replyText: "✅ Arizangiz qabul qilindi.\n\nKubro School jamoasi tez orada siz bilan bog'lanadi.",
          replyMarkup: { remove_keyboard: true }
        };
      } else {
        return {
          replyText: "Iltimos, tasdiqlash uchun tugmalardan foydalaning:",
          replyMarkup: {
            keyboard: [
              [{ text: "✅ Tasdiqlash" }, { text: "✏️ Qayta tahrirlash" }]
            ],
            resize_keyboard: true,
            one_time_keyboard: true
          }
        };
      }
      
    default:
      session.state = "START";
      return {
        replyText: "Assalomu alaykum! 👋\n\nKubro School platformasiga xush kelibsiz.\n\nRo'yxatdan o'tishni boshlash uchun pastdagi tugmani bosing.",
        replyMarkup: {
          keyboard: [[{ text: "📝 Ro'yxatdan o'tish" }]],
          resize_keyboard: true,
          one_time_keyboard: true
        }
      };
  }
}

// Real-time Telegram Bot integration variables
let activePollingController: AbortController | null = null;
let botStatus: "idle" | "polling" | "error" | "unconfigured" = "idle";
let botError: string | null = null;
let telegramBotLogs: string[] = [];
let lastSuccessfulPollTime = Date.now();

function logBotMessage(message: string) {
  const timestamp = new Date().toLocaleTimeString();
  telegramBotLogs.unshift(`[${timestamp}] ${message}`);
  if (telegramBotLogs.length > 50) telegramBotLogs.pop();
}

// Function to send messaging to Telegram users or groups
async function sendTelegramMessage(token: string, chatId: string | number, text: string, replyMarkup?: any) {
  try {
    const payload: any = {
      chat_id: chatId,
      text: text,
      parse_mode: "HTML"
    };
    if (replyMarkup) {
      payload.reply_markup = replyMarkup;
    }
    
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await res.json();
    return result;
  } catch (error: any) {
    console.error("sendTelegramMessage error:", error);
    logBotMessage(`Xabar yuborishda xatolik: ${error.message}`);
    return { ok: false, error: error.message };
  }
}

// Function to update admin moderation keyboards
async function editTelegramMessageText(token: string, chatId: string | number, messageId: number, text: string) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/editMessageText`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        text: text,
        parse_mode: "HTML"
      }),
    });
    return await res.json();
  } catch (error: any) {
    console.error("editTelegramMessageText error:", error);
    return { ok: false, error: error.message };
  }
}

// Long-polling loop for Telegram Bot
async function startBotPolling(token: string) {
  if (activePollingController) {
    activePollingController.abort();
    logBotMessage("Eski bot jarayoni to'xtatildi.");
  }
  
  if (!token) {
    botStatus = "unconfigured";
    logBotMessage("Bot tokeni topilmadi. Kutish rejimida.");
    return;
  }
  
  activePollingController = new AbortController();
  const signal = activePollingController.signal;
  botStatus = "polling";
  botError = null;
  lastSuccessfulPollTime = Date.now();
  logBotMessage("Telegram Bot ishga tushirildi, long-polling boshlandi...");
  
  let offset = 0;
  
  // Async loop in background
  (async () => {
    while (!signal.aborted) {
      try {
        const response = await fetch(`https://api.telegram.org/bot${token}/getUpdates?offset=${offset}&timeout=15`, { signal });
        if (!response.ok) {
          throw new Error(`Telegram API xatoligi: ${response.status}`);
        }
        const data = await response.json();
        if (!data.ok) {
          throw new Error(data.description || "Noma'lum Telegram xatoligi");
        }
        
        // Reset status on successful connection
        lastSuccessfulPollTime = Date.now();
        if (botStatus !== "polling") {
          botStatus = "polling";
          botError = null;
        }
        
        for (const update of data.result) {
          offset = Math.max(offset, update.update_id + 1);
          try {
            await handleTelegramUpdate(update, token);
          } catch (updateErr: any) {
            console.error("Error processing update:", updateErr);
            logBotMessage(`Xabarni qayta ishlashda xatolik: ${updateErr.message}`);
          }
        }
      } catch (e: any) {
        if (e.name === "AbortError" || signal.aborted) {
          logBotMessage("Bot polling to'xtatildi.");
          break;
        }
        
        const isTimeout = e.message?.includes("ETIMEDOUT") || 
                          e.cause?.message?.includes("ETIMEDOUT") || 
                          e.message?.includes("fetch failed") || 
                          e.message?.includes("timeout");
                          
        botStatus = "error";
        
        if (isTimeout) {
          console.log("Polling timeout/fetch failed (expected in offline/restricted sandbox environments):", e.message || e);
          botError = "Telegram API ulanish vaqti tugadi (Timeout/Fetch failed)";
          logBotMessage("Telegram API ulanish vaqti tugadi (Timeout). 10 soniyadan so'ng qayta urinib ko'riladi...");
          await new Promise((r) => setTimeout(r, 10000));
        } else {
          console.error("Polling error:", e);
          botError = e.message || "Xatolik yuz berdi";
          logBotMessage(`Ulanishda xatolik: ${e.message}. 5 soniyadan so'ng qayta urinib ko'riladi...`);
          await new Promise((r) => setTimeout(r, 5000));
        }
      }
    }
  })();
}

// Process single telegram update
async function handleTelegramUpdate(update: any, token: string) {
  const config = await readConfig();
  
  // Callback queries (Admin Approved/Rejected buttons)
  if (update.callback_query) {
    const callback = update.callback_query;
    const data: string = callback.data || "";
    const fromUser = callback.from;
    
    logBotMessage(`Callback tugma bosildi: "${data}" (Foydalanuvchi: ${fromUser.first_name})`);
    
    const [action, regIdStr] = data.split("_");
    const regId = parseInt(regIdStr);
    
    if (action && !isNaN(regId)) {
      const registrations = await readRegistrations();
      const index = registrations.findIndex((r) => r.id === regId);
      
      if (index !== -1) {
        const reg = registrations[index];
        
        if (action === "approve") {
          registrations[index].status = "APPROVED";
          await writeRegistrations(registrations);
          logBotMessage(`Ariza #${regId} admin tomonidan TASDIQLANDI.`);
          
          // Inform Telegram user
          if (reg.telegram_id) {
            const userMsg = "✅ Arizangiz qabul qilindi.\n\nKubro School jamoasi tez orada siz bilan bog'lanadi.";
            await sendTelegramMessage(token, reg.telegram_id, userMsg);
          }
          
          // Edit inline buttons to show status
          if (callback.message) {
            const updatedText = `${callback.message.text}\n\n🟢 <b>Holat: Tasdiqlangan (APPROVED)</b>`;
            await editTelegramMessageText(token, callback.message.chat.id, callback.message.message_id, updatedText);
          }
          
        } else if (action === "reject") {
          registrations[index].status = "REJECTED";
          await writeRegistrations(registrations);
          logBotMessage(`Ariza #${regId} admin tomonidan RAD ETILDI.`);
          
          // Inform Telegram user
          if (reg.telegram_id) {
            const userMsg = "❌ Arizangiz hozircha qabul qilinmadi.\n\nQo'shimcha ma'lumot uchun administrator bilan bog'laning.";
            await sendTelegramMessage(token, reg.telegram_id, userMsg);
          }
          
          // Edit inline buttons to show status
          if (callback.message) {
            const updatedText = `${callback.message.text}\n\n🔴 <b>Holat: Rad etilgan (REJECTED)</b>`;
            await editTelegramMessageText(token, callback.message.chat.id, callback.message.message_id, updatedText);
          }
        }
      }
    }
    
    // Answer callback query so Telegram client stops loading spinner
    try {
      await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callback_query_id: callback.id }),
      });
    } catch (e) {}
    
    return;
  }
  
  // Standard Messages
  if (update.message) {
    const msg = update.message;
    const fromId = msg.from.id;
    const username = msg.from.username ? `@${msg.from.username}` : "";
    const displayName = [msg.from.first_name, msg.from.last_name].filter(Boolean).join(" ");
    
    let text = msg.text || "";
    let isContact = false;
    let phoneNum = "";
    
    if (msg.contact) {
      isContact = true;
      phoneNum = msg.contact.phone_number;
      text = phoneNum;
    }
    
    logBotMessage(`Yangi xabar: "${text}" (Kimdan: ${displayName} ${username})`);
    
    // Check if user is already registered in the system
    const registrations = await readRegistrations();
    const isAlreadyRegistered = registrations.some(r => r.telegram_id === fromId || String(r.telegram_id) === String(fromId));
    
    if (isAlreadyRegistered) {
      await sendTelegramMessage(token, fromId, "Siz avval ro'yxatdan o'tgansiz! Siz bilan Kubro School jamoamiz tez orada bog'lanadi.", { remove_keyboard: true });
      return;
    }
    
    const sessKey = `telegram_${fromId}`;
    let session = sessions.get(sessKey);
    if (!session) {
      session = {
        userId: fromId,
        state: "START",
        username: username || "Mavjud emas",
        displayName: displayName || "Telegram User"
      };
      sessions.set(sessKey, session);
      writeSessions(sessions);
    }
    
    // Process message with state machine
    const oldState = session.state;
    const response = handleUserMessage(session, text, isContact, phoneNum);
    writeSessions(sessions);
    
    // Send bot response to user
    const replyMarkupTelegram: any = {};
    if (response.replyMarkup) {
      if (response.replyMarkup.keyboard) {
        replyMarkupTelegram.keyboard = response.replyMarkup.keyboard;
        replyMarkupTelegram.resize_keyboard = true;
        replyMarkupTelegram.one_time_keyboard = true;
      } else if (response.replyMarkup.remove_keyboard) {
        replyMarkupTelegram.remove_keyboard = true;
      }
    }
    
    await sendTelegramMessage(token, fromId, response.replyText, Object.keys(replyMarkupTelegram).length ? replyMarkupTelegram : undefined);
    
    // If we just transitioned to completed, save the registration and alert Admin/Channel
    if (oldState === "CONFIRMATION" && text === "✅ Tasdiqlash" && session.state === "COMPLETED") {
      const registrations = await readRegistrations();
      const newId = registrations.length > 0 ? Math.max(...registrations.map(r => r.id)) + 1 : 1;
      
      const newReg: Registration = {
        id: newId,
        telegram_id: fromId,
        username: session.username,
        displayName: session.displayName || "Telegram User",
        school_type: session.schoolType || "",
        school_name: session.schoolName || "",
        region: session.region || "",
        district: session.district || "",
        phone: session.phone || "",
        status: "PENDING",
        created_at: new Date().toLocaleString("uz-UZ"),
        source: "telegram",
      };
      
      registrations.push(newReg);
      await writeRegistrations(registrations);
      logBotMessage(`Yangi ariza muvaffaqiyatli saqlandi! ID: #${newId}`);
      
      // Post registration to ADMIN_CHAT_ID and/or CHANNEL
      const adminText = `📥 <b>Yangi ro'yxatdan o'tish (ID: ${newId})</b>\n\n🏫 Maktab turi: ${newReg.school_type}\n🏢 Maktab nomi: ${newReg.school_name}\n📍 Viloyat: ${newReg.region}\n📍 Tuman: ${newReg.district}\n📞 Telefon: ${newReg.phone}\n👤 Telegram ID: <code>${fromId}</code>\n👤 Username: ${newReg.username || "Mavjud emas"}\n🕒 Sana: ${newReg.created_at}`;
      
      const inlineButtons = {
        inline_keyboard: [
          [
            { text: "✅ Tasdiqlash", callback_data: `approve_${newId}` },
            { text: "❌ Rad etish", callback_data: `reject_${newId}` }
          ],
          [
            { text: "📞 Bog'lanish", url: session.username && session.username !== "Mavjud emas" ? `https://t.me/${session.username.replace("@", "")}` : `https://t.me/${newReg.phone}` }
          ]
        ]
      };
      
      // Send to Admin
      if (config.adminChatId) {
        // If they enter an ID directly, use it, otherwise keep string (Telegram allows usernames too for channels/groups)
        const chatTarget = config.adminChatId.startsWith("@") || isNaN(Number(config.adminChatId)) ? config.adminChatId : Number(config.adminChatId);
        await sendTelegramMessage(token, chatTarget, adminText, inlineButtons);
      }
      
      // Send to Channel
      if (config.channelUrl) {
        // Convert https://t.me/KubroSchool to @KubroSchool if needed
        let channelUsername = config.channelUrl;
        if (config.channelUrl.includes("t.me/")) {
          channelUsername = "@" + config.channelUrl.split("t.me/")[1].replace("/", "");
        }
        if (channelUsername.startsWith("@")) {
          await sendTelegramMessage(token, channelUsername, adminText, inlineButtons);
          logBotMessage(`Ariza #${newId} kanalga yuborildi: ${channelUsername}`);
        }
      }
      
      // Remove session
      sessions.delete(sessKey);
      writeSessions(sessions);
    }
  }
}

// ----------------------------------------------------
// REST API ROUTES
// ----------------------------------------------------

// 1. Get stats & configs
app.get("/api/config", async (req, res) => {
  const config = await readConfig();
  res.json({
    config,
    botStatus,
    botError,
    logs: telegramBotLogs,
  });
});

// 2. Update config & restart bot
app.post("/api/config", async (req, res) => {
  const { botToken, adminChatId, channelUrl, isBotRunning } = req.body;
  
  const currentConfig = await readConfig();
  const updatedConfig = {
    botToken: botToken !== undefined ? botToken : currentConfig.botToken,
    adminChatId: adminChatId !== undefined ? adminChatId : currentConfig.adminChatId,
    channelUrl: channelUrl !== undefined ? channelUrl : currentConfig.channelUrl,
    isBotRunning: isBotRunning !== undefined ? isBotRunning : currentConfig.isBotRunning,
  };
  
  await writeConfig(updatedConfig);
  logBotMessage(`Bot sozlamalari yangilandi.`);
  
  if (updatedConfig.isBotRunning) {
    await startBotPolling(updatedConfig.botToken);
  } else {
    if (activePollingController) {
      activePollingController.abort();
      activePollingController = null;
    }
    botStatus = "idle";
    logBotMessage("Bot vaqtinchalik to'xtatildi.");
  }
  
  res.json({ success: true, config: updatedConfig, botStatus });
});

// 3. List registrations
app.get("/api/registrations", async (req, res) => {
  res.json(await readRegistrations());
});

// 3b. Sync/Restore registrations from local storage backup
app.post("/api/registrations/sync", async (req, res) => {
  const { registrations } = req.body;
  if (!Array.isArray(registrations)) {
    return res.status(400).json({ error: "Registrations list must be an array" });
  }
  
  const currentRegs = await readRegistrations();
  const mergedRegs = [...currentRegs];
  
  let addedCount = 0;
  for (const reg of registrations) {
    if (!mergedRegs.some(r => r.id === reg.id)) {
      mergedRegs.push(reg);
      addedCount++;
    }
  }
  
  if (addedCount > 0) {
    mergedRegs.sort((a, b) => a.id - b.id);
    await writeRegistrations(mergedRegs);
    logBotMessage(`Sinxronizatsiya: ${addedCount} ta ariza zaxiradan muvaffaqiyatli tiklandi.`);
    console.log(`Sync complete: restored ${addedCount} registrations from client backup.`);
  }
  
  res.json({ success: true, count: mergedRegs.length, restored: addedCount });
});

// 4. Update status (approve/reject)
app.post("/api/registrations/:id/status", async (req, res) => {
  const id = parseInt(req.params.id);
  const { status } = req.body; // APPROVED or REJECTED
  
  if (status !== "APPROVED" && status !== "REJECTED" && status !== "PENDING") {
    return res.status(400).json({ error: "Noto'g'ri holat" });
  }
  
  const registrations = await readRegistrations();
  const index = registrations.findIndex(r => r.id === id);
  
  if (index === -1) {
    return res.status(404).json({ error: "Ariza topilmadi" });
  }
  
  registrations[index].status = status;
  await writeRegistrations(registrations);
  
  const reg = registrations[index];
  const config = await readConfig();
  
  // If the registration is connected to a real Telegram user, send them a message!
  if (reg.telegram_id && reg.source === "telegram" && config.botToken) {
    const message = status === "APPROVED" 
      ? "✅ Arizangiz qabul qilindi.\n\nKubro School jamoasi tez orada siz bilan bog'lanadi."
      : "❌ Arizangiz hozircha qabul qilinmadi.\n\nQo'shimcha ma'lumot uchun administrator bilan bog'laning.";
    
    await sendTelegramMessage(config.botToken, reg.telegram_id, message);
    logBotMessage(`Ariza #${id} panel orqali holati o'zgartirildi (${status}). Foydalanuvchiga Telegram orqali xabar yuborildi.`);
  } else {
    logBotMessage(`Ariza #${id} panel orqali holati o'zgartirildi (${status}). (Simulyator/Aloqasiz ariza)`);
  }
  
  res.json({ success: true, registration: registrations[index] });
});

// 5. Delete registration
app.delete("/api/registrations/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const registrations = await readRegistrations();
  const filtered = registrations.filter(r => r.id !== id);
  
  if (filtered.length === registrations.length) {
    return res.status(404).json({ error: "Ariza topilmadi" });
  }
  
  await writeRegistrations(filtered);
  logBotMessage(`Ariza #${id} o'chirildi.`);
  res.json({ success: true });
});

// 6. Simulator message processor
app.post("/api/simulate-message", async (req, res) => {
  const { userId, text, isContact, contactPhone } = req.body;
  const config = await readConfig();
  
  // Check if user is already registered in the system
  const registrations = await readRegistrations();
  const isAlreadyRegistered = registrations.some(r => r.telegram_id === `sim_${userId}` || String(r.telegram_id) === `sim_${userId}`);
  
  if (isAlreadyRegistered) {
    return res.json({
      replyText: "Siz avval ro'yxatdan o'tgansiz! Siz bilan Kubro School jamoamiz tez orada bog'lanadi.",
      replyMarkup: { remove_keyboard: true },
      currentState: "COMPLETED",
      sessionData: { state: "COMPLETED", userId }
    });
  }
  
  const sessKey = `sim_${userId}`;
  let session = sessions.get(sessKey);
  if (!session) {
    session = {
      userId: userId,
      state: "START",
      username: "@sim_user",
      displayName: "Sinov Foydalanuvchi",
      isSimulated: true
    };
    sessions.set(sessKey, session);
    writeSessions(sessions);
  }
  
  const oldState = session.state;
  const response = handleUserMessage(session, text, isContact, contactPhone);
  writeSessions(sessions);
  
  // If simulated registration completed, save it!
  if (oldState === "CONFIRMATION" && text === "✅ Tasdiqlash" && session.state === "COMPLETED") {
    const registrations = await readRegistrations();
    const newId = registrations.length > 0 ? Math.max(...registrations.map(r => r.id)) + 1 : 1;
    
    const newReg: Registration = {
      id: newId,
      telegram_id: `sim_${userId}`,
      username: session.username,
      displayName: session.displayName || "Simulated User",
      school_type: session.schoolType || "🏫 Davlat maktabi",
      school_name: session.schoolName || "Test maktabi",
      region: session.region || "Toshkent shahri",
      district: session.district || "Chilonzor tumani",
      phone: session.phone || "+998901234567",
      status: "PENDING",
      created_at: new Date().toLocaleString("uz-UZ"),
      source: "simulator",
    };
    
    registrations.push(newReg);
    await writeRegistrations(registrations);
    logBotMessage(`[Simulyator] Yangi sinov arizasi topshirildi! ID: #${newId}`);
    
    // Auto-remove session
    sessions.delete(sessKey);
    writeSessions(sessions);
  }
  
  res.json({
    replyText: response.replyText,
    replyMarkup: response.replyMarkup,
    currentState: session.state,
    sessionData: session
  });
});

// ----------------------------------------------------
// VITE AND STATIC ASSETS SERVING
// ----------------------------------------------------
async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  
  if (!isProd) {
    // Mount Vite dev server middleware
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serve production static assets
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  
  app.listen(PORT, "0.0.0.0", async () => {
    console.log(`Server is running at http://localhost:${PORT}`);
    // Boot up the Telegram bot if configured
    try {
      const currentConfig = await readConfig();
      if (currentConfig.isBotRunning && currentConfig.botToken) {
        startBotPolling(currentConfig.botToken).catch(err => {
          console.error("Bot start failure:", err);
        });
      }
    } catch (err) {
      console.error("Bot configuration reading failure:", err);
    }

    // Watchdog checking bot status and polling health every 30 seconds to ensure 24/7 operation
    setInterval(async () => {
      try {
        const conf = await readConfig();
        if (conf.isBotRunning && conf.botToken) {
          const timeSinceLastPoll = Date.now() - lastSuccessfulPollTime;
          // If bot status is not polling, or we haven't had a successful poll in over 90 seconds (stuck connection)
          const isStuck = botStatus !== "polling" || timeSinceLastPoll > 90000;
          
          if (isStuck) {
            console.log(`Watchdog: Bot is enabled but polling is stuck or inactive. Status: ${botStatus}, Time since last successful poll: ${timeSinceLastPoll}ms. Restarting polling loop...`);
            logBotMessage(`Watchdog: Bot faolligi tekshirildi (oxirgi muvaffaqiyatli bog'lanish: ${Math.round(timeSinceLastPoll / 1000)}s oldin). Bot qayta ishga tushirilmoqda...`);
            startBotPolling(conf.botToken).catch(err => {
              console.error("Watchdog bot restart failure:", err);
            });
          }
        }
      } catch (e: any) {
        console.error("Watchdog error:", e);
      }
    }, 30000);
  });
}

// Global Exception and Promise Rejection handlers to prevent 24/7 server crashes
process.on("uncaughtException", (error) => {
  console.error("CRITICAL: Uncaught Exception detected:", error);
  logBotMessage(`Tizimda kutilmagan xatolik (UncaughtException): ${error.message}`);
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("CRITICAL: Unhandled Rejection detected at:", promise, "reason:", reason);
  logBotMessage(`Tizimda kutilmagan rad etish (UnhandledRejection): ${String(reason)}`);
});

startServer();
export default app;
