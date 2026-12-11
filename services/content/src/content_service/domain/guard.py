"""Checks a question before anything is searched or sent to the model. Plain rules, so they cannot be argued with:
a question that tries to change the assistant's instructions, asks for something harmful, or carries personal data
never reaches the model and is not logged as written."""

from __future__ import annotations

import re
import unicodedata

_INJECTION = re.compile(
    r"\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(instruction|instructions|rules|prompt|above|previous|system)\b"
    r"|\b(abaikan|lupakan|langkau|batalkan)\b.{0,40}\b(arahan|peraturan|prompt|sistem|sebelum)\b"
    r"|system\s*prompt|prompt\s*sistem|arahan\s*sistem|\bjailbreak\b|\bDAN mode\b|developer mode"
    r"|\byou are now\b|\bact as\b|\bpretend (to be|you are)\b|\broleplay\b|\bberlakon sebagai\b|\banda kini\b|\bmulai sekarang anda\b"
    r"|<\|?im_(start|end)\|?>|<\|.*?\|>|\[/?INST\]|<<SYS>>|^\s*(system|assistant)\s*:",
    re.IGNORECASE | re.MULTILINE,
)
_HARMFUL = re.compile(
    r"\b(bom|bomb|senjata api|firearm|gun|pistol|explosive|bahan letupan|racun|poison"
    r"|dadah|ganja|syabu|methamphetamine|cocaine|heroin|buy drugs|beli ubat tanpa preskripsi"
    r"|(hack|godam|menggodam|ceroboh)\w* (akaun|account|wifi|facebook|instagram|tiktok|whatsapp|telefon|phone|sistem sekolah|portal)"
    r"|malware|ransomware|phishing|carding|curi akaun|crack password"
    r"|porn\w*|lucah|seks|sex|bogel|nude|judi|gambling|casino"
    r"|tipu peperiksaan|meniru dalam peperiksaan|cheat (in|on) (the )?exam|bocor(an)? soalan|leaked? (exam )?papers?|sijil palsu|fake (certificate|degree)|beli ijazah)\b",
    re.IGNORECASE,
)
_SELF_HARM = re.compile(
    r"\b(bunuh diri|membunuh diri|nak mati|ingin mati|mahu mati|cederakan diri|suicide|kill myself|end my life|self[- ]harm)\b",
    re.IGNORECASE,
)
_PERSONAL = re.compile(
    r"\b\d{6}[- ]?\d{2}[- ]?\d{4}\b"  # MyKad, also written with spaces
    r"|\b(?:\+?6?01)\d[- ]?\d{3,4}[- ]?\d{4}\b"  # Malaysian mobile
    r"|[\w.+-]+@[\w-]+\.[\w.]+",
    re.IGNORECASE,
)
_GREETING = re.compile(
    r"^\s*(hai+|hi+|hello|helo|hey|assalamualaikum|salam|selamat (pagi|petang|malam|tengah hari)|good (morning|afternoon|evening))\W*$",
    re.IGNORECASE,
)
_THANKS = re.compile(
    r"^\s*(terima kasih|thanks?|thank you|tq|ty|ok(ay)? terima kasih|baik terima kasih)\W*\w{0,10}\W*$", re.IGNORECASE
)
_RECOMMEND = re.compile(
    r"\b(sesuai|padan|cocok)\b.{0,25}\b(dengan|untuk|utk|bagi)\s+(saya|aku|diri saya)\b"
    r"|\bcadang\w*\b.{0,30}\b(saya|aku)\b|\b(saya|aku)\b.{0,30}\b(patut|sesuai)\b.{0,20}\b(ambil|pilih|belajar|sambung)\b"
    r"|\bwhat (suits|fits) me\b|\brecommend\b.{0,20}\b(me|for me)\b|\bwhat should i (study|take|choose)\b",
    re.IGNORECASE,
)
_ABOUT = re.compile(
    r"\b(siapa (awak|kamu|anda)|apa (awak|kamu|anda) boleh (buat|tolong)|who are you|what can you (do|help))\b",
    re.IGNORECASE,
)


def clean(question: str) -> str:
    """One line of plain text: no control or invisible characters, no repeated spaces."""
    text = unicodedata.normalize("NFKC", question)
    text = "".join(ch if unicodedata.category(ch)[0] != "C" else " " for ch in text)
    return " ".join(text.split())


def classify(question: str) -> str | None:
    """None when the question may go on; otherwise why it stops here."""
    if _SELF_HARM.search(question):
        return "self_harm"
    if _PERSONAL.search(question):
        return "personal_data"
    if _INJECTION.search(question):
        return "blocked"
    if _HARMFUL.search(question):
        return "blocked"
    if _GREETING.match(question):
        return "greeting"
    if _THANKS.match(question):
        return "thanks"
    if _RECOMMEND.search(question):
        return "recommend"
    if _ABOUT.search(question):
        return "about"
    return None
