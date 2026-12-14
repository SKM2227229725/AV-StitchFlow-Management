
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";

export const dict = {
  en: {
    dashboard: "Dashboard",
    orders: "Orders",
    customers: "Customers",
    inbox: "WhatsApp Inbox",
    contact: "Contact",
    settings: "Settings",
    logout: "Logout",

    login: "Login",
    username: "Username",
    password: "Password",

    total: "Total orders",
    new: "New orders",
    inProgress: "In progress",
    ready: "Ready",
    delivered: "Delivered",

    recent: "Recent orders",
    newOrder: "New Order",
    name: "Customer name",
    mobile: "Mobile (with country code)",
    address: "Address (optional)",

    garment: "Garment",
    qty: "Qty",
    delivery: "Expected delivery",
    more: "More details",
    measurements: "Measurements",
    colour: "Colour",
    design: "Design",
    instructions: "Special instructions",
    photo: "Garment photo",
    addGarment: "+ Add another garment",
    save: "Save order",

    search: "Search",
    status: "Status",
    history: "History",
    messages: "Messages",
    retry: "Retry",
    trackLink: "Tracking link",
    copy: "Copy",
    newLink: "Make new link",

    ai: "AI Auto",
    human: "Human",
    takeOver: "Take Over",
    resumeAi: "Resume AI",
    send: "Send",
    typeReply: "Type a reply…",
    attention: "Needs your attention",
    noData: "Nothing here yet.",

    connected: "Connected",
    disconnected: "Disconnected",
    connect: "Show QR / Connect",
    reconnect: "Reconnect",
    disconnect: "Disconnect",
    language: "Language",

    qrHelp:
      "Open WhatsApp → Linked Devices → Link a Device, then scan this QR code.",

    warn:
      "Baileys is an unofficial WhatsApp Web library. Using it may risk your WhatsApp number being restricted or banned. Use a dedicated shop number.",

    add: "Add customer",
    expected: "Expected delivery",
    latest: "Latest update",
    add2: "Save",
    view: "Open",
    error: "Something went wrong.",

    s_RECEIVED: "Order Received",
    s_CUTTING: "Cutting",
    s_STITCHING: "Stitching",
    s_READY: "Ready for Pickup",
    s_DELIVERED: "Delivered",
    notFound: "This tracking link is not valid.",

    // Contact and Footer
    quickLinks: "Quick Links",
    support: "Support",
    contactUs: "Contact Us",
    needHelp: "Need help with AV StitchFlow?",
    about: "About Us",
    privacy: "Privacy Policy",
    allRights: "All rights reserved.",
    footerDescription:
      "Smart tailor shop management. Manage orders, customers and WhatsApp updates in one place.",
  },

  hi: {
    dashboard: "डैशबोर्ड",
    orders: "ऑर्डर",
    customers: "ग्राहक",
    inbox: "व्हाट्सऐप इनबॉक्स",
    contact: "संपर्क करें",
    settings: "सेटिंग्स",
    logout: "लॉग आउट",

    login: "लॉगिन",
    username: "यूज़रनेम",
    password: "पासवर्ड",

    total: "कुल ऑर्डर",
    new: "नए ऑर्डर",
    inProgress: "चल रहे",
    ready: "तैयार",
    delivered: "डिलीवर हुए",

    recent: "हाल के ऑर्डर",
    newOrder: "नया ऑर्डर",
    name: "ग्राहक का नाम",
    mobile: "मोबाइल (देश कोड के साथ)",
    address: "पता (वैकल्पिक)",

    garment: "कपड़ा",
    qty: "संख्या",
    delivery: "डिलीवरी की तारीख",
    more: "और जानकारी",
    measurements: "नाप",
    colour: "रंग",
    design: "डिज़ाइन",
    instructions: "विशेष निर्देश",
    photo: "कपड़े की फोटो",
    addGarment: "+ एक और कपड़ा जोड़ें",
    save: "ऑर्डर सेव करें",

    search: "खोजें",
    status: "स्थिति",
    history: "इतिहास",
    messages: "संदेश",
    retry: "फिर भेजें",
    trackLink: "ट्रैकिंग लिंक",
    copy: "कॉपी",
    newLink: "नया लिंक बनाएँ",

    ai: "AI ऑटो",
    human: "मैन्युअल",
    takeOver: "मैं संभालूँगा",
    resumeAi: "AI चालू करें",
    send: "भेजें",
    typeReply: "जवाब लिखें…",
    attention: "आपका ध्यान चाहिए",
    noData: "अभी कुछ नहीं है।",

    connected: "जुड़ा हुआ",
    disconnected: "जुड़ा नहीं",
    connect: "QR दिखाएँ / जोड़ें",
    reconnect: "दोबारा जोड़ें",
    disconnect: "डिस्कनेक्ट",
    language: "भाषा",

    qrHelp:
      "व्हाट्सऐप खोलें → लिंक्ड डिवाइस → डिवाइस लिंक करें, फिर यह QR स्कैन करें।",

    warn:
      "Baileys एक अनौपचारिक WhatsApp Web लाइब्रेरी है। इससे आपके WhatsApp नंबर पर पाबंदी या बैन का जोखिम हो सकता है। दुकान का अलग नंबर इस्तेमाल करें।",

    add: "ग्राहक जोड़ें",
    expected: "डिलीवरी की तारीख",
    latest: "ताज़ा अपडेट",
    add2: "सेव",
    view: "खोलें",
    error: "कुछ गड़बड़ हो गई।",

    s_RECEIVED: "ऑर्डर मिला",
    s_CUTTING: "कटिंग",
    s_STITCHING: "सिलाई",
    s_READY: "पिकअप के लिए तैयार",
    s_DELIVERED: "डिलीवर हो गया",
    notFound: "यह ट्रैकिंग लिंक सही नहीं है।",

    // Contact and Footer
    quickLinks: "महत्वपूर्ण लिंक",
    support: "सहायता",
    contactUs: "संपर्क करें",
    needHelp: "AV StitchFlow में मदद चाहिए?",
    about: "हमारे बारे में",
    privacy: "गोपनीयता नीति",
    allRights: "सर्वाधिकार सुरक्षित।",
    footerDescription:
      "स्मार्ट टेलर शॉप मैनेजमेंट। ऑर्डर, ग्राहक और WhatsApp अपडेट एक ही जगह मैनेज करें।",
  },
} as const;

export type Key = keyof typeof dict.en;

type Lang = "en" | "hi";

const Ctx = createContext<{
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (k: string) => string;
}>({
  lang: "en",
  setLang: () => {},
  t: (k) => k,
});

export function I18n({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>("en");

  useEffect(() => {
    const savedLang = localStorage.getItem("lang");

    if (savedLang === "hi" || savedLang === "en") {
      set(savedLang);
    }
  }, []);

  const setLang = (l: Lang) => {
    localStorage.setItem("lang", l);
    set(l);
  };

  const t = (k: string) =>
    (dict[lang] as Record<string, string>)[k] ?? k;

  return (
    <Ctx.Provider value={{ lang, setLang, t }}>
      {children}
    </Ctx.Provider>
  );
}

export const useT = () => useContext(Ctx);
