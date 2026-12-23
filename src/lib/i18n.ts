import type { Language } from "./types";

export interface TranslationPack {
  langName: string;
  shortLabel: string;
  brandSubtitle: string;
  navMeeseva: string;
  navOnline: string;
  navLocker: string;
  navHistory: string;
  heroBadge: string;
  heroTitleCustomer: string;
  heroSubtitleCustomer: string;
  heroTitleOwner: string;
  heroSubtitleOwner: string;
  heroTitleAdmin: string;
  heroSubtitleAdmin: string;
  searchPlaceholder: string;
  applyNow: string;
  payNow: string;
  viewHistory: string;
  signOut: string;
  resetDemo: string;
  inbox: string;
  inboxOutbox: string;
  languageLabel: string;
  historyMenu: string;
  profile: string;
  support: string;
  complaint: string;
  security: string;
  switchRole: string;
  meesevaHeading: string;
  meesevaSubheading: string;
  onlineHeading: string;
  onlineSubheading: string;
  lockerHeading: string;
  lockerSubheading: string;
  historyHeading: string;
  historySubheading: string;
  noResults: string;
}

export const TRANSLATIONS: Record<Language, TranslationPack> = {
  en: {
    langName: "English",
    shortLabel: "EN",
    brandSubtitle: "MeeSeva & Digital Citizen Services",
    navMeeseva: "MeeSeva Services",
    navOnline: "Online Works",
    navLocker: "Document Locker",
    navHistory: "History & Payments",
    heroBadge: "Telangana Citizen Service Center",
    heroTitleCustomer: "Government Services, Simplified & Tracked",
    heroSubtitleCustomer:
      "Apply for 17 MeeSeva services and 79 online utility services, store verified documents safely, and pay securely in one place.",
    heroTitleOwner: "MeeSeva Operator Desk",
    heroSubtitleOwner:
      "Claim pending citizen applications with atomic task locking, open official government portals, message applicants, and close completed files.",
    heroTitleAdmin: "Super Admin Command Center",
    heroSubtitleAdmin:
      "Manage live service fees and official URLs, monitor revenue and applications, resolve citizen grievances, and audit every portal event.",
    searchPlaceholder: "Search Aadhaar, Income, EC, RTA, Passport, Pensions...",
    applyNow: "Apply Now",
    payNow: "Pay Now (Gateway)",
    viewHistory: "View History",
    signOut: "Sign Out",
    resetDemo: "Reset Demo Data",
    inbox: "Inbox & SMS Alerts",
    inboxOutbox: "Inbox / Outbox",
    languageLabel: "Language",
    historyMenu: "History",
    profile: "Profile",
    support: "Help & Support",
    complaint: "Complaint Box",
    security: "Production Security",
    switchRole: "Switch Role",
    meesevaHeading: "MeeSeva Departments",
    meesevaSubheading: "12 official state citizen service desks with fixed processing timelines",
    onlineHeading: "Online Works & Utilities",
    onlineSubheading: "22 categories & 79 digital services organized in quick accordions",
    lockerHeading: "Citizen Document Locker",
    lockerSubheading: "6 categories & 45 document types with 5 MB validation and instant reuse",
    historyHeading: "Applications & Payment History",
    historySubheading: "Track live status, complete pending payments, and print official receipts",
    noResults: "No matching services found. Try clearing your search or filter.",
  },
  te: {
    langName: "తెలుగు",
    shortLabel: "తెలుగు",
    brandSubtitle: "మీసేవ & డిజిటల్ పౌర సేవలు",
    navMeeseva: "మీసేవ సేవలు",
    navOnline: "ఆన్‌లైన్ పనులు",
    navLocker: "డాక్యుమెంట్ లాకర్",
    navHistory: "చరిత్ర & చెల్లింపులు",
    heroBadge: "తెలంగాణ పౌర సేవా కేంద్రం",
    heroTitleCustomer: "ప్రభుత్వ సేవలు, సులభంగా మరియు ట్రాకింగ్‌తో",
    heroSubtitleCustomer:
      "17 మీసేవ సేవలు మరియు 79 ఆన్‌లైన్ సేవలకు దరఖాస్తు చేసుకోండి, పత్రాలను సురక్షితంగా భద్రపరచండి మరియు ఆన్‌లైన్‌లో చెల్లించండి.",
    heroTitleOwner: "మీసేవ ఆపరేటర్ డెస్క్",
    heroSubtitleOwner:
      "పెండింగ్ దరఖాస్తులను స్వీకరించండి, అధికారిక ప్రభుత్వ పోర్టల్‌లను తెరవండి, దరఖాస్తుదారులకు సందేశం పంపండి మరియు పనులను పూర్తి చేయండి.",
    heroTitleAdmin: "సూపర్ అడ్మిన్ కమాండ్ సెంటర్",
    heroSubtitleAdmin:
      "సేవా రుసుములు మరియు అధికారిక లింక్‌లను నిర్వహించండి, చెల్లింపులను పర్యవేక్షించండి, ఫిర్యాదులను పరిష్కరించండి మరియు ఆడిట్ లాగ్‌లను చూడండి.",
    searchPlaceholder: "ఆధార్, ఆదాయం, EC, RTA, పాస్‌పోర్ట్, పెన్షన్లు శోధించండి...",
    applyNow: "దరఖాస్తు చేయండి",
    payNow: "ఇప్పుడే చెల్లించండి",
    viewHistory: "చరిత్ర చూడండి",
    signOut: "సైన్ అవుట్",
    resetDemo: "డెమో డేటా రీసెట్",
    inbox: "ఇన్‌బాక్స్ & SMS అలర్ట్‌లు",
    inboxOutbox: "ఇన్‌బాక్స్ / అవుట్‌బాక్స్",
    languageLabel: "భాష",
    historyMenu: "చరిత్ర",
    profile: "ప్రొఫైల్",
    support: "సహాయం & మద్దతు",
    complaint: "ఫిర్యాదు పెట్టె",
    security: "భద్రతా నిర్మాణం",
    switchRole: "రోల్ మార్చండి",
    meesevaHeading: "మీసేవ విభాగాలు",
    meesevaSubheading: "నిర్ణీత సమయాలతో 12 అధికారిక రాష్ట్ర పౌర సేవా విభాగాలు",
    onlineHeading: "ఆన్‌లైన్ పనులు & యుటిలిటీస్",
    onlineSubheading: "22 విభాగాలు & 79 డిజిటల్ సేవలు",
    lockerHeading: "పౌర డాక్యుమెంట్ లాకర్",
    lockerSubheading: "6 విభాగాలు & 45 పత్రాల రకాలు (గరిష్టంగా 5 MB)",
    historyHeading: "దరఖాస్తులు & చెల్లింపుల చరిత్ర",
    historySubheading: "స్థితిని ట్రాక్ చేయండి మరియు రసీదులను ప్రింట్ చేయండి",
    noResults: "సరిపోలే సేవలు కనుగొనబడలేదు. దయచేసి శోధనను మార్చి ప్రయత్నించండి.",
  },
  hi: {
    langName: "हिन्दी",
    shortLabel: "हिन्दी",
    brandSubtitle: "मीसेवा एवं डिजिटल नागरिक सेवाएं",
    navMeeseva: "मीसेवा सेवाएं",
    navOnline: "ऑनलाइन कार्य",
    navLocker: "दस्तावेज़ लॉकर",
    navHistory: "इतिहास और भुगतान",
    heroBadge: "तेलंगाना नागरिक सेवा केंद्र",
    heroTitleCustomer: "सरकारी सेवाएं, सरल और ट्रैक की गई",
    heroSubtitleCustomer:
      "17 मीसेवा सेवाओं और 79 ऑनलाइन सेवाओं के लिए आवेदन करें, दस्तावेज़ सुरक्षित रखें और एक ही स्थान पर भुगतान करें।",
    heroTitleOwner: "मीसेवा ऑपरेटर डेस्क",
    heroSubtitleOwner:
      "लंबित आवेदनों को सुरक्षित रूप से स्वीकार करें, आधिकारिक सरकारी पोर्टल खोलें, आवेदकों को संदेश भेजें और कार्य पूर्ण करें।",
    heroTitleAdmin: "सुपर एडमिन कमांड सेंटर",
    heroSubtitleAdmin:
      "सेवा शुल्क और आधिकारिक URL प्रबंधित करें, भुगतान ट्रैक करें, शिकायतों का समाधान करें और ऑडिट लॉग देखें।",
    searchPlaceholder: "आधार, आय, EC, RTA, पासपोर्ट, पेंशन खोजें...",
    applyNow: "आवेदन करें",
    payNow: "अभी भुगतान करें",
    viewHistory: "इतिहास देखें",
    signOut: "साइन आउट",
    resetDemo: "डेमो डेटा रीसेट",
    inbox: "इनबॉक्स और SMS अलर्ट",
    inboxOutbox: "इनबॉक्स / आउटबॉक्स",
    languageLabel: "भाषा",
    historyMenu: "इतिहास",
    profile: "प्रोफ़ाइल",
    support: "सहायता और समर्थन",
    complaint: "शिकायत बॉक्स",
    security: "सुरक्षा आर्किटेक्चर",
    switchRole: "भूमिका बदलें",
    meesevaHeading: "मीसेवा विभाग",
    meesevaSubheading: "निश्चित समय-सीमा के साथ 12 आधिकारिक नागरिक सेवा डेस्क",
    onlineHeading: "ऑनलाइन कार्य और उपयोगिताएं",
    onlineSubheading: "22 श्रेणियां और 79 डिजिटल सेवाएं",
    lockerHeading: "नागरिक दस्तावेज़ लॉकर",
    lockerSubheading: "6 श्रेणियां और 45 दस्तावेज़ प्रकार (अधिकतम 5 MB)",
    historyHeading: "आवेदन और भुगतान इतिहास",
    historySubheading: "लाइव स्थिति ट्रैक करें और रसीद प्रिंट करें",
    noResults: "कोई मेल खाने वाली सेवा नहीं मिली। कृपया खोज बदलकर प्रयास करें।",
  },
};
