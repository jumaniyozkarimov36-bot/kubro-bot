export interface PythonFile {
  path: string;
  code: string;
  description: string;
}

export const PYTHON_BOT_FILES: PythonFile[] = [
  {
    path: "config.py",
    description: "Bot tokeni va admin sozlamalarini .env faylidan yuklash",
    code: `import os
from dotenv import load_dotenv

# .env faylini yuklash
load_dotenv()

BOT_TOKEN = os.getenv("BOT_TOKEN", "8903255554:AAHwiRKBGOEIsYJ7arxWmq7_zdcoa2VDdeQ")
ADMIN_CHAT_ID = os.getenv("ADMIN_CHAT_ID", "KubroSchool")  # Telegram ID yoki username
CHANNEL_ID = os.getenv("CHANNEL_ID", "@KubroSchool")      # Ma'lumotlar boradigan kanal

# Agar ADMIN_CHAT_ID raqam bo'lsa int ga o'tkazish
try:
    ADMIN_CHAT_ID = int(ADMIN_CHAT_ID)
except ValueError:
    pass
`
  },
  {
    path: "database.py",
    description: "SQLite ma'lumotlar bazasini yaratish va arizalarni saqlash",
    code: `import sqlite3
from datetime import datetime

class Database:
    def __init__(self, db_file="kubro_school.db"):
        self.db_file = db_file
        self.create_table()

    def get_connection(self):
        conn = sqlite3.connect(self.db_file)
        conn.row_factory = sqlite3.Row
        return conn

    def create_table(self):
        with self.get_connection() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS registrations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    telegram_id INTEGER,
                    username TEXT,
                    school_type TEXT,
                    school_name TEXT,
                    region TEXT,
                    district TEXT,
                    phone TEXT,
                    status TEXT DEFAULT 'PENDING',
                    created_at TEXT
                )
            """)
            conn.commit()

    def add_registration(self, telegram_id, username, school_type, school_name, region, district, phone):
        created_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with self.get_connection() as conn:
            cursor = conn.execute("""
                INSERT INTO registrations (telegram_id, username, school_type, school_name, region, district, phone, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (telegram_id, username, school_type, school_name, region, district, phone))
            conn.commit()
            return cursor.lastrowid

    def update_status(self, reg_id, status):
        with self.get_connection() as conn:
            conn.execute("UPDATE registrations SET status = ? WHERE id = ?", (status, reg_id))
            conn.commit()

    def get_registration(self, reg_id):
        with self.get_connection() as conn:
            row = conn.execute("SELECT * FROM registrations WHERE id = ?", (reg_id,)).fetchone()
            return dict(row) if row else None

    def is_registered(self, telegram_id):
        with self.get_connection() as conn:
            row = conn.execute("SELECT id FROM registrations WHERE telegram_id = ?", (telegram_id,)).fetchone()
            return row is not None
`
  },
  {
    path: "states.py",
    description: "Foydalanuvchi holatlarini boshqarish uchun FSM klasslari",
    code: `from aiogram.fsm.state import State, StatesGroup

class RegistrationStates(StatesGroup):
    school_type = State()    # Maktab turi (Davlat / Xususiy)
    school_name = State()    # Maktab nomi
    region = State()         # Viloyat
    district = State()       # Tuman
    phone = State()          # Telefon raqami
    confirmation = State()   # Tasdiqlash bosqichi
`
  },
  {
    path: "keyboards.py",
    description: "Bot uchun barcha Reply va Inline tugmalarni shakllantirish",
    code: `from aiogram.types import ReplyKeyboardMarkup, KeyboardButton, InlineKeyboardMarkup, InlineKeyboardButton
from aiogram.utils.keyboard import ReplyKeyboardBuilder, InlineKeyboardBuilder

def get_start_keyboard():
    builder = ReplyKeyboardBuilder()
    builder.button(text="📝 Ro'yxatdan o'tish")
    return builder.as_markup(resize_keyboard=True, one_time_keyboard=True)

def get_school_type_keyboard():
    builder = ReplyKeyboardBuilder()
    builder.button(text="🏫 Davlat maktabi")
    builder.button(text="🏢 Xususiy maktab")
    builder.adjust(2)
    return builder.as_markup(resize_keyboard=True, one_time_keyboard=True)

# Viloyatlar ro'yxati
REGIONS = [
    "Toshkent shahri", "Toshkent viloyati", "Andijon viloyati", 
    "Farg'ona viloyati", "Namangan viloyati", "Buxoro viloyati", 
    "Navoiy viloyati", "Xorazm viloyati", "Samarqand viloyati", 
    "Qashqadaryo viloyati", "Surxondaryo viloyati", "Jizzax viloyati", 
    "Sirdaryo viloyati", "Qoraqalpog'iston Respublikasi"
]

def get_regions_keyboard():
    builder = ReplyKeyboardBuilder()
    for region in REGIONS:
        builder.button(text=region)
    builder.adjust(2)
    return builder.as_markup(resize_keyboard=True)

# Ba'zi tumanlar namunasi (To'liq ro'yxatni utils/districts.py da ko'rishingiz mumkin)
def get_districts_keyboard(districts_list):
    builder = ReplyKeyboardBuilder()
    for district in districts_list:
        builder.button(text=district)
    builder.adjust(2)
    return builder.as_markup(resize_keyboard=True)

def get_phone_keyboard():
    builder = ReplyKeyboardBuilder()
    builder.button(text="📞 Telefon raqamini yuborish", request_contact=True)
    return builder.as_markup(resize_keyboard=True, one_time_keyboard=True)

def get_confirmation_keyboard():
    builder = ReplyKeyboardBuilder()
    builder.button(text="✅ Tasdiqlash")
    builder.button(text="✏️ Qayta tahrirlash")
    builder.adjust(2)
    return builder.as_markup(resize_keyboard=True, one_time_keyboard=True)

def get_admin_moderation_keyboard(registration_id):
    builder = InlineKeyboardBuilder()
    builder.button(text="✅ Tasdiqlash", callback_data=f"approve_{registration_id}")
    builder.button(text="❌ Rad etish", callback_data=f"reject_{registration_id}")
    builder.button(text="📞 Bog'lanish", callback_data=f"contact_{registration_id}")
    builder.adjust(2, 1)
    return builder.as_markup()
`
  },
  {
    path: "utils/districts.py",
    description: "Viloyatlar va ularga mos tumanlar ma'lumotlar ombori",
    code: `DISTRICTS_MAPPING = {
    "Toshkent shahri": [
        "Yunusobod tumani", "Mirzo Ulug'bek tumani", "Chilonzor tumani", 
        "Uchtepa tumani", "Yashnobod tumani", "Mirobod tumani", 
        "Yakkasaroy tumani", "Shayxontohur tumani", "Olmazor tumani", 
        "Sergeli tumani", "Yangihayot tumani", "Bektemir tumani"
    ],
    "Toshkent viloyati": [
        "Chirchiq shahri", "Angren shahri", "Olmaliq shahri", "Bekobod shahri",
        "Zangiota tumani", "Qibray tumani", "Bo'stonliq tumani", "Parkent tumani"
    ],
    "Andijon viloyati": [
        "Andijon shahri", "Asaka tumani", "Shahrixon tumani", "Oltinko'l tumani",
        "Baliqchi tumani", "Bo'ston tumani", "Izboskan tumani", "Jalaquduq tumani"
    ],
    "Farg'ona viloyati": [
        "Farg'ona shahri", "Qo'qon shahri", "Marg'ilon shahri", "Quva tumani",
        "Rishton tumani", "Oltiariq tumani", "Bag'dod tumani", "Buvayda tumani"
    ],
    "Namangan viloyati": [
        "Namangan shahri", "Chust tumani", "Kosonsoy tumani", "Pop tumani",
        "To'raqo'rg'on tumani", "Uychi tumani", "Uchqo'rg'on tumani"
    ],
    "Buxoro viloyati": [
        "Buxoro shahri", "Gijduvon tumani", "Kogon tumani", "Qorako'l tumani",
        "Olot tumani", "Romitan tumani", "Shofirkon tumani"
    ],
    "Navoiy viloyati": [
        "Navoiy shahri", "Zarafshon shahri", "Karmana tumani", "Qiziltepa tumani",
        "Xatirchi tumani", "Nurota tumani"
    ],
    "Samarqand viloyati": [
        "Samarqand shahri", "Kattaqo'rg'on shahri", "Urgut tumani", "Bulung'ur tumani",
        "Jomboy tumani", "Ishtixon tumani", "Pastdarg'om tumani"
    ],
    "Qashqadaryo viloyati": [
        "Qarshi shahri", "Shahrisabz shahri", "Kitob tumani", "Yakkabog' tumani",
        "G'uzor tumani", "Dehqonobod tumani", "Koson tumani"
    ],
    "Surxondaryo viloyati": [
        "Termiz shahri", "Sherobod tumani", "Denov tumani", "Boysun tumani",
        "Jarqo'rg'on tumani", "Qumqo'rg'on tumani", "Sho'rchi tumani"
    ],
    "Jizzax viloyati": [
        "Jizzax shahri", "G'allaorol tumani", "Zomin tumani", "Do'stlik tumani",
        "Baxmal tumani", "Zarbdor tumani", "Sharof Rashidov tumani"
    ],
    "Sirdaryo viloyati": [
        "Guliston shahri", "Shirin shahri", "Yangiyer shahri", "Boyovut tumani",
        "Sardoba tumani", "Oqoltin tumani", "Sayxunobod tumani"
    ],
    "Qoraqalpog'iston Respublikasi": [
        "Nukus shahri", "Qo'ng'irot tumani", "To'rtko'l tumani", "Beruniy tumani",
        "Amudaryo tumani", "Ellikqal'a tumani"
    ]
}
`
  },
  {
    path: "handlers.py",
    description: "Bot amallari, FSM zanjiri va admin tasdiqlash callback xabarlari",
    code: `from aiogram import Router, F, Bot
from aiogram.filters import CommandStart, Command
from aiogram.fsm.context import FSMContext
from aiogram.types import Message, CallbackQuery, ReplyKeyboardRemove
from datetime import datetime

from states import RegistrationStates
from config import ADMIN_CHAT_ID, CHANNEL_ID
from database import Database
from keyboards import (
    get_start_keyboard, get_school_type_keyboard, get_regions_keyboard,
    get_districts_keyboard, get_phone_keyboard, get_confirmation_keyboard,
    get_admin_moderation_keyboard
)
from utils.districts import DISTRICTS_MAPPING

router = Router()
db = Database()

@router.message(CommandStart())
async def cmd_start(message: Message, state: FSMContext):
    await state.clear()
    
    # Check if already registered
    if db.is_registered(message.from_user.id):
        await message.answer(
            "Siz avval ro'yxatdan o'tgansiz! Siz bilan Kubro School jamoamiz tez orada bog'lanadi."
        )
        return
        
    text = (
        "Assalomu alaykum! 👋\\n\\n"
        "Kubro School platformasiga xush kelibsiz.\\n\\n"
        "Ro'yxatdan o'tishni boshlash uchun pastdagi tugmani bosing."
    )
    await message.answer(text, reply_markup=get_start_keyboard())

@router.message(F.text == "📝 Ro'yxatdan o'tish")
async def start_registration(message: Message, state: FSMContext):
    # Check if already registered
    if db.is_registered(message.from_user.id):
        await message.answer(
            "Siz avval ro'yxatdan o'tgansiz! Siz bilan Kubro School jamoamiz tez orada bog'lanadi."
        )
        return
        
    await state.set_state(RegistrationStates.school_type)
    await message.answer(
        "Kubro School arizasini to'ldirishni boshlaymiz.\\n\\nMaktab turini tanlang:",
        reply_markup=get_school_type_keyboard()
    )

@router.message(RegistrationStates.school_type, F.text.in_(["🏫 Davlat maktabi", "🏢 Xususiy maktab"]))
async def process_school_type(message: Message, state: FSMContext):
    await state.update_data(school_type=message.text)
    await state.set_state(RegistrationStates.school_name)
    await message.answer("Maktab nomini kiriting:", reply_markup=ReplyKeyboardRemove())

@router.message(RegistrationStates.school_name)
async def process_school_name(message: Message, state: FSMContext):
    await state.update_data(school_name=message.text)
    await state.set_state(RegistrationStates.region)
    await message.answer("Viloyatingizni tanlang:", reply_markup=get_regions_keyboard())

@router.message(RegistrationStates.region)
async def process_region(message: Message, state: FSMContext):
    region_name = message.text
    if region_name not in DISTRICTS_MAPPING:
        await message.answer("Iltimos, viloyatingizni tugmalar orqali tanlang!")
        return

    await state.update_data(region=region_name)
    await state.set_state(RegistrationStates.district)
    districts = DISTRICTS_MAPPING.get(region_name, [])
    await message.answer(
        f"{region_name} tumanini tanlang:",
        reply_markup=get_districts_keyboard(districts)
    )

@router.message(RegistrationStates.district)
async def process_district(message: Message, state: FSMContext):
    data = await state.get_data()
    region_name = data.get("region")
    districts = DISTRICTS_MAPPING.get(region_name, [])
    
    if message.text not in districts:
        await message.answer("Iltimos, tumaningizni tugmalar orqali tanlang!")
        return

    await state.update_data(district=message.text)
    await state.set_state(RegistrationStates.phone)
    await message.answer(
        "Telefon raqamingizni yuboring (Tugmani bosing yoki +998XXXXXXXXX formatida yozing):",
        reply_markup=get_phone_keyboard()
    )

@router.message(RegistrationStates.phone)
async def process_phone(message: Message, state: FSMContext):
    phone_number = ""
    if message.contact:
        phone_number = message.contact.phone_number
        if not phone_number.startswith("+"):
            phone_number = "+" + phone_number
    else:
        phone_number = message.text
        if not (phone_number.startswith("+") or phone_number.isdigit()):
            await message.answer("Iltimos, to'g'ri telefon raqam kiriting!")
            return

    await state.update_data(phone=phone_number)
    await state.set_state(RegistrationStates.confirmation)
    
    data = await state.get_data()
    summary_text = (
        f"📋 Arizangiz ma'lumotlari:\\n\\n"
        f"🏫 Maktab turi: {data.get('school_type')}\\n"
        f"🏢 Maktab nomi: {data.get('school_name')}\\n"
        f"📍 Viloyat: {data.get('region')}\\n"
        f"📍 Tuman: {data.get('district')}\\n"
        f"📞 Telefon raqami: {phone_number}\\n\\n"
        f"Ma'lumotlar to'g'rimi?"
    )
    await message.answer(summary_text, reply_markup=get_confirmation_keyboard())

@router.message(RegistrationStates.confirmation, F.text == "✏️ Qayta tahrirlash")
async def restart_editing(message: Message, state: FSMContext):
    await state.set_state(RegistrationStates.school_type)
    await message.answer(
        "Qaytadan tahrirlash. Maktab turini tanlang:",
        reply_markup=get_school_type_keyboard()
    )

@router.message(RegistrationStates.confirmation, F.text == "✅ Tasdiqlash")
async def confirm_registration(message: Message, state: FSMContext, bot: Bot):
    data = await state.get_data()
    user_id = message.from_user.id
    username = f"@{message.from_user.username}" if message.from_user.username else "Mavjud emas"
    
    # Ma'lumotlar bazasiga saqlash
    reg_id = db.add_registration(
        telegram_id=user_id,
        username=username,
        school_type=data.get('school_type'),
        school_name=data.get('school_name'),
        region=data.get('region'),
        district=data.get('district'),
        phone=data.get('phone')
    )
    
    await state.clear()
    await message.answer(
        "✅ Arizangiz muvaffaqiyatli topshirildi. Tez orada siz bilan bog'lanamiz!",
        reply_markup=ReplyKeyboardRemove()
    )
    
    # Adminga yuborish matni
    admin_text = (
        f"📥 Yangi ro'yxatdan o'tish (ID: {reg_id})\\n\\n"
        f"🏫 Maktab turi: {data.get('school_type')}\\n"
        f"🏢 Maktab nomi: {data.get('school_name')}\\n"
        f"📍 Viloyat: {data.get('region')}\\n"
        f"📍 Tuman: {data.get('district')}\\n"
        f"📞 Telefon: {data.get('phone')}\\n"
        f"👤 Telegram ID: {user_id}\\n"
        f"👤 Username: {username}\\n"
        f"🕒 Sana: {datetime.now().strftime('%Y-%m-%d %H:%M')}"
    )
    
    # ADMIN_CHAT_ID ga va Kanalga yuborish
    try:
        markup = get_admin_moderation_keyboard(reg_id)
        if ADMIN_CHAT_ID:
            await bot.send_message(chat_id=ADMIN_CHAT_ID, text=admin_text, reply_markup=markup)
        if CHANNEL_ID:
            await bot.send_message(chat_id=CHANNEL_ID, text=admin_text, reply_markup=markup)
    except Exception as e:
        print(f"Xabar yuborishda xatolik: {e}")

# Admin moderatsiya Callback handlers
@router.callback_query(F.data.startswith("approve_"))
async def admin_approve(callback: CallbackQuery, bot: Bot):
    reg_id = int(callback.data.split("_")[1])
    reg = db.get_registration(reg_id)
    
    if reg:
        db.update_status(reg_id, "APPROVED")
        # Foydalanuvchiga xabar yuborish
        try:
            user_text = (
                "✅ Arizangiz qabul qilindi.\\n\\n"
                "Kubro School jamoasi tez orada siz bilan bog'lanadi."
            )
            await bot.send_message(chat_id=reg["telegram_id"], text=user_text)
        except Exception as e:
            print(f"Foydalanuvchiga xabar borishda xatolik: {e}")
            
        # Admin xabarini yangilash
        await callback.message.edit_text(
            text=callback.message.text + "\\n\\n🟢 Holat: Tasdiqlandi (Approved)",
            reply_markup=None
        )
        await callback.answer("Ariza tasdiqlandi!")

@router.callback_query(F.data.startswith("reject_"))
async def admin_reject(callback: CallbackQuery, bot: Bot):
    reg_id = int(callback.data.split("_")[1])
    reg = db.get_registration(reg_id)
    
    if reg:
        db.update_status(reg_id, "REJECTED")
        # Foydalanuvchiga xabar yuborish
        try:
            user_text = (
                "❌ Arizangiz hozircha qabul qilinmadi.\\n\\n"
                "Qo'shimcha ma'lumot uchun administrator bilan bog'laning."
            )
            await bot.send_message(chat_id=reg["telegram_id"], text=user_text)
        except Exception as e:
            print(f"Foydalanuvchiga xabar borishda xatolik: {e}")
            
        # Admin xabarini yangilash
        await callback.message.edit_text(
            text=callback.message.text + "\\n\\n🔴 Holat: Rad etildi (Rejected)",
            reply_markup=None
        )
        await callback.answer("Ariza rad etildi!")

@router.callback_query(F.data.startswith("contact_"))
async def admin_contact(callback: CallbackQuery):
    reg_id = int(callback.data.split("_")[1])
    reg = db.get_registration(reg_id)
    
    if reg:
        username = reg.get("username", "")
        if username and username != "Mavjud emas":
            await callback.answer(url=f"https://t.me/{username.replace('@', '')}")
        else:
            await callback.answer(f"Username yo'q. Tel: {reg['phone']}", show_alert=True)
`
  },
  {
    path: "main.py",
    description: "Botni ishga tushiruvchi asosiy kirish nuqtasi",
    code: `import asyncio
import logging
import sys

from aiogram import Bot, Dispatcher
from config import BOT_TOKEN
from handlers import router

async def main():
    # Logging sozlash
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
        handlers=[
            logging.StreamHandler(sys.stdout)
        ]
    )

    # Botni ishga tushirish
    bot = Bot(token=BOT_TOKEN)
    dp = Dispatcher()

    # Routerni qo'shish
    dp.include_router(router)

    # Pollingni boshlash
    print("Kubro School Bot muvaffaqiyatli ishga tushdi (aiogram 3.x)...")
    await dp.start_polling(bot)

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except (KeyboardInterrupt, SystemExit):
        print("Bot to'xtatildi!")
`
  }
];
