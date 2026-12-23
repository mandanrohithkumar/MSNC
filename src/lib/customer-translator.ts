import type { Language } from "./types";

type DictPair = [te: string, hi: string];

/**
 * Exact phrase & sentence translations for the Customer View portal.
 * Covers navigation, flyouts, all 17 MeeSeva services, all 22 Online Works
 * categories + 79 services, all 6 Document Locker categories + 45 documents,
 * application forms, payment modal, history tables, alerts, and footer.
 */
const PHRASE_DICT: Record<string, DictPair> = {
  // Navigation & Core Menu
  "Meeseva": ["మీసేవ", "मीसेवा"],
  "MeeSeva": ["మీసేవ", "मीसेवा"],
  "online works": ["ఆన్‌లైన్ పనులు", "ऑनलाइन कार्य"],
  "Online Works": ["ఆన్‌లైన్ పనులు", "ऑनलाइन कार्य"],
  "Online": ["ఆన్‌లైన్", "ऑनलाइन"],
  "documents": ["పత్రాలు", "दस्तावेज़"],
  "Documents": ["పత్రాలు", "दस्तावेज़"],
  "Locker": ["లాకర్", "लॉकर"],
  "Apps": ["దరఖాస్తులు", "आवेदन"],
  "Profile": ["ప్రొఫైల్", "प्रोफ़ाइल"],
  "Inbox / Outbox": ["ఇన్‌బాక్స్ / అవుట్‌బాక్స్", "इनबॉक्स / आउटबॉक्स"],
  "Inbox": ["ఇన్‌బాక్స్", "इनबॉक्स"],
  "Outbox": ["అవుట్‌బాక్స్", "आउटबॉक्स"],
  "Language": ["భాష", "भाषा"],
  "Help & Support": ["సహాయం & మద్దతు", "सहायता और समर्थन"],
  "History": ["చరిత్ర", "इतिहास"],
  "Search History": ["శోధన చరిత్ర", "खोज इतिहास"],
  "Payment History": ["చెల్లింపుల చరిత్ర", "भुगतान इतिहास"],
  "Delete History": ["చరిత్రను తొలగించండి", "इतिहास हटाएँ"],
  "Sign Out": ["సైన్ అవుట్", "साइन आउट"],
  "Customer": ["కస్టమర్", "ग्राहक"],
  "Citizen Self-Service Portal": ["పౌర స్వీయ-సేవా పోర్టల్", "नागरिक स्व-सेवा पोर्टल"],
  "Open portal menu": ["పోర్టల్ మెనూ తెరవండి", "पोर्टल मेनू खोलें"],
  "More options": ["మరిన్ని ఎంపికలు", "अधिक विकल्प"],
  "Open search": ["శోధన తెరవండి", "खोज खोलें"],
  "Close search": ["శోధన మూసివేయండి", "खोज बंद करें"],
  "Toggle color theme": ["రంగు థీమ్ మార్చండి", "रंग थीम बदलें"],
  "Switch to Light Mode": ["లైట్ మోడ్‌కి మార్చండి", "लाइट मोड में बदलें"],
  "Switch to Dark Mode": ["డార్క్ మోడ్‌కి మార్చండి", "डार्क मोड में बदलें"],
  "Search services, applications, or documents...": [
    "సేవలు, దరఖాస్తులు లేదా పత్రాలు శోధించండి...",
    "सेवाएं, आवेदन या दस्तावेज़ खोजें...",
  ],
  "Workspace View": ["వర్క్‌స్పేస్ వీక్షణ", "कार्यक्षेत्र दृश्य"],
  "Owner View": ["ఓనర్ వీక్షణ", "ओनर दृश्य"],
  "Customer View": ["కస్టమర్ వీక్షణ", "ग्राहक दृश्य"],
  "Back to Categories": ["వర్గాలకు తిరిగి వెళ్ళండి", "श्रेणियों पर वापस जाएं"],
  "Print Record": ["రికార్డు ప్రింట్ చేయండి", "रिकॉर्ड प्रिंट करें"],
  "Print Receipt": ["రసీదు ప్రింట్ చేయండి", "रसीद प्रिंट करें"],
  "Receipt": ["రసీదు", "रसीद"],
  "All": ["అన్నీ", "सभी"],

  // Flyout UI text
  "Account Details": ["ఖాతా వివరాలు", "खाता विवरण"],
  "Active Session": ["యాక్టివ్ సెషన్", "सक्रिय सत्र"],
  "Name": ["పేరు", "नाम"],
  "Full Name": ["పూర్తి పేరు", "पूरा नाम"],
  "Phone Number": ["ఫోన్ నంబర్", "फ़ोन नंबर"],
  "Email ID": ["ఈమెయిల్ ID", "ईमेल ID"],
  "Not provided": ["అందించబడలేదు", "उपलब्ध नहीं"],
  "Authenticated customer session": ["ధృవీకరించబడిన కస్టమర్ సెషన్", "प्रमाणित ग्राहक सत्र"],
  "Owner Name": ["ఓనర్ పేరు", "ओनर का नाम"],
  "Call": ["కాల్ చేయండి", "कॉल करें"],
  "Mail": ["మెయిల్ చేయండి", "ईमेल करें"],
  "Email": ["ఈమెయిల్", "ईमेल"],
  "Copy": ["కాపీ", "कॉपी"],
  "Copied": ["కాపీ చేయబడింది", "कॉपी हो गया"],
  "Direct Support Channels": ["ప్రత్యక్ష మద్దతు వివరాలు", "प्रत्यक्ष सहायता माध्यम"],
  "Reach out directly for application help or status queries.": [
    "దరఖాస్తు సహాయం లేదా స్థితి వివరాల కోసం నేరుగా సంప్రదించండి.",
    "आवेदन सहायता या स्थिति की जानकारी के लिए सीधे संपर्क करें।",
  ],
  "Select Portal Language": ["పోర్టల్ భాషను ఎంచుకోండి", "पोर्टल भाषा चुनें"],
  "Changes apply across the customer portal and stay saved on reload.": [
    "మార్పులు కస్టమర్ పోర్టల్ అంతటా వర్తిస్తాయి మరియు రీలోడ్ చేసినా సేవ్ అయి ఉంటాయి.",
    "बदलाव पूरे ग्राहक पोर्टल पर लागू होते हैं और रीलोड के बाद भी सुरक्षित रहते हैं।",
  ],
  "Active": ["యాక్టివ్", "सक्रिय"],
  "Assigned Owner": ["కేటాయించిన ఓనర్", "नियुक्त ओनर"],
  "Owner Account / Email": ["ఓనర్ ఖాతా / ఈమెయిల్", "ओनर खाता / ईमेल"],
  "Task Reference": ["టాస్క్ రిఫరెన్స్", "कार्य संदर्भ"],
  "From Owner": ["ఓనర్ నుండి", "ओनर से"],
  "From You": ["మీ నుండి", "आपकी ओर से"],
  "Sent to": ["పంపబడినది", "भेजा गया"],
  "No owner has accepted a task yet. Incoming replies from your assigned owner will appear here.": [
    "ఇంకా ఏ ఓనర్ దరఖాస్తును స్వీకరించలేదు. మీ కేటాయించిన ఓనర్ నుండి వచ్చే ప్రత్యుత్తరాలు ఇక్కడ కనిపిస్తాయి.",
    "अभी तक किसी ओनर ने आवेदन स्वीकार नहीं किया है। आपके नियुक्त ओनर से आने वाले उत्तर यहाँ दिखाई देंगे।",
  ],
  "Are you sure you want to leave the website?": [
    "మీరు ఖచ్చితంగా వెబ్‌సైట్ నుండి బయటకు వెళ్లాలనుకుంటున్నారా?",
    "क्या आप वाकई वेबसाइट छोड़ना चाहते हैं?",
  ],
  "Your active session stays saved if you reload or return later.": [
    "మీరు రీలోడ్ చేసినా లేదా తర్వాత తిరిగి వచ్చినా మీ యాక్టివ్ సెషన్ సేవ్ అయి ఉంటుంది.",
    "यदि आप रीलोड करें या बाद में वापस आएं तो आपका सक्रिय सत्र सुरक्षित रहेगा।",
  ],
  "Stay": ["ఉండండి", "यहीं रहें"],
  "Leave Website": ["వెబ్‌సైట్ వదిలివేయండి", "वेबसाइट छोड़ें"],
  "Assigned owner messaging": [
    "కేటాయించిన ఓనర్ సందేశాలు",
    "नियुक्त ओनर संदेश",
  ],
  "Compose & sent log": [
    "సందేశం రాయండి & పంపినవి",
    "संदेश लिखें और भेजे गए",
  ],
  "Send Message": ["సందేశం పంపండి", "संदेश भेजें"],
  "Sent Messages": ["పంపిన సందేశాలు", "भेजे गए संदेश"],
  "Sent": ["పంపబడింది", "भेजा गया"],
  "New": ["కొత్తది", "नया"],
  "Received": ["అందినవి", "प्राप्त"],
  "Subject / Task Tag (optional)": [
    "విషయం / టాస్క్ ట్యాగ్ (ఐచ్ఛికం)",
    "विषय / कार्य टैग (वैकल्पिक)",
  ],
  "Write your message...": ["మీ సందేశాన్ని రాయండి...", "अपना संदेश लिखें..."],
  "General Support": ["సాధారణ మద్దతు", "सामान्य सहायता"],
  "No owner assigned yet. Messages will be routed to general support.": [
    "ఇంకా ఏ ఓనర్ కేటాయించబడలేదు. సందేశాలు సాధారణ మద్దతు ఈమెయిల్‌కు పంపబడతాయి.",
    "अभी कोई ओनर नियुक्त नहीं है। संदेश सामान्य सहायता ईमेल पर भेजे जाएंगे।",
  ],
  "Recipient": ["స్వీకర్త", "प्राप्तकर्ता"],
  "No owner has accepted a task yet.": [
    "ఇంకా ఏ ఓనర్ దరఖాస్తును స్వీకరించలేదు.",
    "अभी तक किसी ओनर ने आवेदन स्वीकार नहीं किया है।",
  ],
  "Once an owner accepts your application, your direct message thread will appear here.": [
    "ఓనర్ మీ దరఖాస్తును స్వీకరించగానే, మీ ప్రత్యక్ష సందేశ సంభాషణ ఇక్కడ కనిపిస్తుంది.",
    "जैसे ही कोई ओनर आपका आवेदन स्वीकार करेगा, आपकी सीधी संदेश बातचीत यहाँ दिखाई देगी।",
  ],
  "Type a message to the assigned owner...": [
    "కేటాయించిన ఓనర్‌కు సందేశం టైప్ చేయండి...",
    "नियुक्त ओनर को संदेश लिखें...",
  ],
  "Send": ["పంపండి", "भेजें"],
  "No messages in this thread yet.": [
    "ఈ సంభాషణలో ఇంకా సందేశాలు లేవు.",
    "इस थ्रेड में अभी कोई संदेश नहीं है।",
  ],
  "No incoming messages yet.": ["ఇంకా అందిన సందేశాలు లేవు.", "अभी कोई प्राप्त संदेश नहीं है।"],
  "No sent messages yet.": ["ఇంకా పంపిన సందేశాలు లేవు.", "अभी कोई भेजा गया संदेश नहीं है।"],
  "Select a task thread": ["టాస్క్ థ్రెడ్‌ను ఎంచుకోండి", "कार्य थ्रेड चुनें"],
  "No search history yet.": ["ఇంకా శోధన చరిత్ర లేదు.", "अभी कोई खोज इतिहास नहीं है।"],
  "Your recent catalog searches will appear here.": [
    "మీ ఇటీవలి శోధనలు ఇక్కడ కనిపిస్తాయి.",
    "आपकी हाल की खोजें यहाँ दिखाई देंगी।",
  ],
  "No payment history yet.": ["ఇంకా చెల్లింపుల చరిత్ర లేదు.", "अभी कोई भुगतान इतिहास नहीं है।"],
  "Completed transactions and receipts will appear here.": [
    "పూర్తయిన చెల్లింపులు మరియు రసీదులు ఇక్కడ కనిపిస్తాయి.",
    "पूर्ण लेन-देन और रसीदें यहाँ दिखाई देंगी।",
  ],
  "Delete item": ["అంశాన్ని తొలగించండి", "आइटम हटाएँ"],
  "Run search": ["శోధించండి", "खोज चलाएँ"],
  "Reference": ["రిఫరెన్స్", "संदर्भ"],
  "Service": ["సేవ", "सेवा"],
  "Amount": ["మొత్తం", "राशि"],
  "Status": ["స్థితి", "स्थिति"],
  "Date": ["తేదీ", "तारीख"],
  "Threads": ["థ్రెడ్లు", "थ्रेड"],
  "Thread": ["థ్రెడ్", "थ्रेड"],

  // MeeSeva Header & Office Notes
  "MeeSeva Official Services": ["మీసేవ అధికారిక సేవలు", "मीसेवा आधिकारिक सेवाएं"],
  "Direct access to revenue certificates, land records, civil supplies and utility services with official dept processing.": [
    "అధికారిక శాఖా ప్రక్రియతో రెవెన్యూ సర్టిఫికెట్లు, భూమి రికార్డులు, పౌర సరఫరాలు మరియు యుటిలిటీ సేవలకు ప్రత్యక్ష ప్రవేశం.",
    "आधिकारिक विभागीय प्रक्रिया के साथ राजस्व प्रमाणपत्र, भूमि रिकॉर्ड, नागरिक आपूर्ति और उपयोगिता सेवाओं तक सीधी पहुँच।",
  ],
  "Visit Police Station": ["పోలీస్ స్టేషన్‌ను సందర్శించండి", "पुलिस स्टेशन जाएं"],
  "Visit MRO Office": ["MRO కార్యాలయాన్ని సందర్శించండి", "MRO कार्यालय जाएं"],
  "Visit Municipal Office": ["మున్సిపల్ కార్యాలయాన్ని సందర్శించండి", "नगर पालिका कार्यालय जाएं"],
  "Visit Municipal / MRO Office": ["మున్సిపల్ / MRO కార్యాలయాన్ని సందర్శించండి", "नगर पालिका / MRO कार्यालय जाएं"],
  "GHMC Ward Office / MeeSeva": ["GHMC వార్డు కార్యాలయం / మీసేవ", "GHMC वार्ड कार्यालय / मीसेवा"],
  "Visit Tahsildar / Notary Office": ["తహసీల్దార్ / నోటరీ కార్యాలయాన్ని సందర్శించండి", "तहसीलदार / नोटरी कार्यालय जाएं"],
  "Visit MRO / Tahsildar Office": ["MRO / తహసీల్దార్ కార్యాలయాన్ని సందర్శించండి", "MRO / तहसीलदार कार्यालय जाएं"],

  // All 17 MeeSeva Services
  "Police Verification": ["పోలీస్ వెరిఫికేషన్", "पुलिस सत्यापन"],
  "Ration Card": ["రేషన్ కార్డు", "राशन कार्ड"],
  "Ration Card Correction": ["రేషన్ కార్డు సవరణ", "राशन कार्ड सुधार"],
  "Death Certificate": ["మరణ ధృవీకరణ పత్రం", "मृत्यु प्रमाण पत्र"],
  "Birth Certificate": ["జనన ధృవీకరణ పత్రం", "जन्म प्रमाण पत्र"],
  "Missing Document File": ["కోల్పోయిన పత్రం ఫైల్", "खोए दस्तावेज़ की फ़ाइल"],
  "Income Certificate": ["ఆదాయ ధృవీకరణ పత్రం", "आय प्रमाण पत्र"],
  "Caste Certificate": ["కుల ధృవీకరణ పత్రం", "जाति प्रमाण पत्र"],
  "Non-Creamy Layer (NCL) Certificate": ["నాన్-క్రీమీ లేయర్ (NCL) సర్టిఫికెట్", "नॉन-क्रीमी लेयर (NCL) प्रमाण पत्र"],
  "EWS Certificate": ["EWS ధృవీకరణ పత్రం", "EWS प्रमाण पत्र"],
  "OBC Certificate": ["OBC ధృవీకరణ పత్రం", "OBC प्रमाण पत्र"],
  "Agriculture Income": ["వ్యవసాయ ఆదాయ పత్రం", "कृषि आय प्रमाण पत्र"],
  "Non-Availability Birth Certificate": ["జనన లభ్యత లేని ధృవీకరణ పత్రం", "जन्म अनुपलब्धता प्रमाण पत्र"],
  "Non-Availability Death Certificate": ["మరణ లభ్యత లేని ధృవీకరణ పత్రం", "मृत्यु अनुपलब्धता प्रमाण पत्र"],
  "UBC (Unregistered Birth Certificate)": ["UBC (నమోదు కాని జనన ధృవీకరణ పత్రం)", "UBC (अपंजीकृत जन्म प्रमाण पत्र)"],
  "Gap Certificate": ["గ్యాప్ సర్టిఫికెట్", "गैप प्रमाण पत्र"],
  "Nativity Certificate": ["స్థానికత (నేటివిటీ) సర్టిఫికెట్", "निवास (नेटिविटी) प्रमाण पत्र"],

  // Online Works Heading & 22 Categories
  "Select a category to view available services and apply online": [
    "అందుబాటులో ఉన్న సేవలను చూడటానికి మరియు ఆన్‌లైన్‌లో దరఖాస్తు చేయడానికి ఒక వర్గాన్ని ఎంచుకోండి",
    "उपलब्ध सेवाएं देखने और ऑनलाइन आवेदन करने के लिए एक श्रेणी चुनें",
  ],
  "Aadhaar Services": ["ఆధార్ సేవలు", "आधार सेवाएं"],
  "Enrollment, updates, e-Aadhaar, PVC card, and UIDAI verification": [
    "నమోదు, అప్‌డేట్‌లు, ఈ-ఆధార్, PVC కార్డు మరియు UIDAI వెరిఫికేషన్",
    "नामांकन, अपडेट, ई-आधार, PVC कार्ड और UIDAI सत्यापन",
  ],
  "Passport Services": ["పాస్‌పోర్ట్ సేవలు", "पासपोर्ट सेवाएं"],
  "Fresh passport, renewal, and appointment slot booking": [
    "కొత్త పాస్‌పోర్ట్, పునరుద్ధరణ మరియు అపాయింట్‌మెంట్ స్లాట్ బుకింగ్",
    "नया पासपोर्ट, नवीनीकरण और अपॉइंटमेंट स्लॉट बुकिंग",
  ],
  "Police e-Challan / Citizen": ["పోలీస్ ఈ-చలాన్ / పౌర సేవలు", "पुलिस ई-चालान / नागरिक सेवाएं"],
  "Traffic challan lookup, FIR copy, and citizen verification": [
    "ట్రాఫిక్ చలాన్ తనిఖీ, FIR కాపీ మరియు పౌర వెరిఫికేషన్",
    "ट्रैफ़िक चालान जाँच, FIR कॉपी और नागरिक सत्यापन",
  ],
  "RTA Transport Services": ["RTA రవాణా సేవలు", "RTA परिवहन सेवाएं"],
  "Licence renewals, Parivahan slots, RC status, and NOCs": [
    "లైసెన్స్ పునరుద్ధరణ, పరివాహన్ స్లాట్లు, RC స్థితి మరియు NOCలు",
    "लाइसेंस नवीनीकरण, परिवहन स्लॉट, RC स्थिति और NOC",
  ],
  "Voter / ECI Services": ["ఓటర్ / ECI సేవలు", "मतदाता / ECI सेवाएं"],
  "New Form 6, corrections, e-EPIC download, and polling lookup": [
    "కొత్త ఫారం 6, సవరణలు, ఈ-EPIC డౌన్‌లోడ్ మరియు పోలింగ్ బూత్ శోధన",
    "नया फॉर्म 6, सुधार, ई-EPIC डाउनलोड और मतदान केंद्र खोज",
  ],
  "Exams & Admissions": ["పరీక్షలు & ప్రవేశాలు", "परीक्षाएं और प्रवेश"],
  "TG ITI, CPGET, DOST, SSC/Inter Results, RGUKT, EAMCET, ICET": [
    "TG ITI, CPGET, DOST, SSC/ఇంటర్ ఫలితాలు, RGUKT, EAMCET, ICET",
    "TG ITI, CPGET, DOST, SSC/इंटर परिणाम, RGUKT, EAMCET, ICET",
  ],
  "TS Govt Schemes": ["తెలంగాణ ప్రభుత్వ పథకాలు", "तेलंगाना सरकारी योजनाएं"],
  "Praja Palana, Gruha Jyothi, Mahalakshmi, and Indiramma schemes": [
    "ప్రజా పాలన, గృహ జ్యోతి, మహాలక్ష్మి మరియు ఇందిరమ్మ పథకాలు",
    "प्रजा पालन, गृह ज्योति, महालक्ष्मी और इंदिराम्मा योजनाएं",
  ],
  "PM-Kisan Samman Nidhi": ["పీఎం-కిసాన్ సమ్మాన్ నిధి", "पीएम-किसान सम्मान निधि"],
  "Farmer e-KYC, new registration, and installment status": [
    "రైతు ఈ-KYC, కొత్త నమోదు మరియు విడత స్థితి",
    "किसान ई-KYC, नया पंजीकरण और किस्त स्थिति",
  ],
  "TS Govt Employee Services": ["తెలంగాణ ప్రభుత్వ ఉద్యోగుల సేవలు", "तेलंगाना सरकारी कर्मचारी सेवाएं"],
  "IFMIS pay slips, GPF statements, and TSGLI policy services": [
    "IFMIS పే స్లిప్పులు, GPF స్టేట్‌మెంట్లు మరియు TSGLI పాలసీ సేవలు",
    "IFMIS वेतन पर्चियाँ, GPF विवरण और TSGLI पॉलिसी सेवाएं",
  ],
  "Telangana Registration Dept": ["తెలంగాణ రిజిస్ట్రేషన్ శాఖ", "तेलंगाना पंजीकरण विभाग"],
  "IGRS encumbrance search, market value, slot booking, and deeds": [
    "IGRS EC శోధన, మార్కెట్ విలువ, స్లాట్ బుకింగ్ మరియు దస్తావేజులు",
    "IGRS EC खोज, बाज़ार मूल्य, स्लॉट बुकिंग और विलेख",
  ],
  "Student Services": ["విద్యార్థి సేవలు", "छात्र सेवाएं"],
  "ePASS scholarships, bus pass, ABC ID, and hall tickets": [
    "ePASS స్కాలర్‌షిప్‌లు, బస్సు పాస్, ABC ID మరియు హాల్ టికెట్లు",
    "ePASS छात्रवृत्ति, बस पास, ABC ID और हॉल टिकट",
  ],
  "LPG Gas Bookings": ["LPG గ్యాస్ బుకింగ్‌లు", "LPG गैस बुकिंग"],
  "Bharat Gas, HP Gas, and Indane refill & e-KYC services": [
    "భారత్ గ్యాస్, HP గ్యాస్ మరియు ఇండేన్ రీఫిల్ & ఈ-KYC సేవలు",
    "भारत गैस, HP गैस और इंडेन रिफिल व ई-KYC सेवाएं",
  ],
  "PAN Services": ["PAN కార్డు సేవలు", "PAN कार्ड सेवाएं"],
  "Electricity Bills": ["విద్యుత్ బిల్లులు", "बिजली बिल"],
  "Municipal Corp Services": ["మున్సిపల్ కార్పొరేషన్ సేవలు", "नगर निगम सेवाएं"],
  "Civil Supplies & Ration": ["పౌర సరఫరాలు & రేషన్", "नागरिक आपूर्ति और राशन"],
  "Social Security Aasara": ["సామాజిక భద్రత ఆసరా", "सामाजिक सुरक्षा आसरा"],
  "Labour Dept Online": ["కార్మిక శాఖ ఆన్‌లైన్", "श्रम विभाग ऑनलाइन"],
  "Legal Metrology": ["లీగల్ మెట్రాలజీ", "विधिक माप विज्ञान"],
  "Fire Services NOC": ["అగ్నిమాపక సేవల NOC", "अग्निशमन सेवा NOC"],
  "Employment Exchange": ["ఉపాధి కల్పన కేంద్రం", "रोज़गार कार्यालय"],
  "Agriculture & Farmers Welfare": ["వ్యవసాయం & రైతు సంక్షేమం", "कृषि और किसान कल्याण"],

  // All 79 Online Service Titles
  "e-Aadhaar PDF Download": ["ఈ-ఆధార్ PDF డౌన్‌లోడ్", "ई-आधार PDF डाउनलोड"],
  "Order Aadhaar PVC Card": ["ఆధార్ PVC కార్డు ఆర్డర్", "आधार PVC कार्ड ऑर्डर"],
  "Aadhaar Address Update": ["ఆధార్ చిరునామా అప్‌డేట్", "आधार पता अपडेट"],
  "POI / POA 10-Year Document Update": ["POI / POA 10-సంవత్సరాల పత్రం అప్‌డేట్", "POI / POA 10-वर्ष दस्तावेज़ अपडेट"],
  "Biometric Lock / Unlock": ["బయోమెట్రిక్ లాక్ / అన్‌లాక్", "बायोमेट्रिक लॉक / अनलॉक"],
  "Check Aadhaar Update Status": ["ఆధార్ అప్‌డేట్ స్థితి తనిఖీ", "आधार अपडेट स्थिति जाँच"],
  "Verify Mobile & Bank Seeding Status": ["మొబైల్ & బ్యాంక్ సీడింగ్ స్థితి తనిఖీ", "मोबाइल और बैंक सीडिंग स्थिति जाँच"],
  "Book Aadhaar Seva Kendra Slot": ["ఆధార్ సేవా కేంద్రం స్లాట్ బుకింగ్", "आधार सेवा केंद्र स्लॉट बुकिंग"],
  "Fresh Passport Application (PSK Slot)": ["కొత్త పాస్‌పోర్ట్ దరఖాస్తు (PSK స్లాట్)", "नया पासपोर्ट आवेदन (PSK स्लॉट)"],
  "Passport Renewal / Re-issue": ["పాస్‌పోర్ట్ పునరుద్ధరణ / రీ-ఇష్యూ", "पासपोर्ट नवीनीकरण / पुनः जारी"],
  "TS Traffic e-Challan Check & Pay": ["TS ట్రాఫిక్ ఈ-చలాన్ తనిఖీ & చెల్లింపు", "TS ट्रैफ़िक ई-चालान जाँच और भुगतान"],
  "Download FIR / Petition Status": ["FIR డౌన్‌లోడ్ / పిటిషన్ స్థితి", "FIR डाउनलोड / याचिका स्थिति"],
  "Lost Document / Mobile Report (CEIR)": ["కోల్పోయిన పత్రం / మొబైల్ రిపోర్ట్ (CEIR)", "खोए दस्तावेज़ / मोबाइल रिपोर्ट (CEIR)"],
  "Driving Licence Renewal": ["డ్రైవింగ్ లైసెన్స్ పునరుద్ధరణ", "ड्राइविंग लाइसेंस नवीनीकरण"],
  "Duplicate RC / Smart Card": ["డూప్లికేట్ RC / స్మార్ట్ కార్డు", "डुप्लीकेट RC / स्मार्ट कार्ड"],
  "Hypothecation Removal (HPT)": ["హైపోథికేషన్ తొలగింపు (HPT)", "हाइपोथिकेशन हटाना (HPT)"],
  "Vehicle Interstate NOC": ["వాహన అంతర్-రాష్ట్ర NOC", "वाहन अंतर-राज्यीय NOC"],
  "New Voter ID (Form 6)": ["కొత్త ఓటర్ ID (ఫారం 6)", "नया मतदाता ID (फॉर्म 6)"],
  "Voter Correction / Shifting (Form 8)": ["ఓటర్ సవరణ / మార్పు (ఫారం 8)", "मतदाता सुधार / स्थानांतरण (फॉर्म 8)"],
  "e-EPIC Digital Voter Download": ["ఈ-EPIC డిజిటల్ ఓటర్ డౌన్‌లోడ్", "ई-EPIC डिजिटल मतदाता डाउनलोड"],
  "Electoral Roll & Booth Search": ["ఓటర్ల జాబితా & పోలింగ్ బూత్ శోధన", "मतदाता सूची और मतदान केंद्र खोज"],
  "TG ITI Admissions": ["TG ITI ప్రవేశాలు", "TG ITI प्रवेश"],
  "TG CPGET Application & Counseling": ["TG CPGET దరఖాస్తు & కౌన్సెలింగ్", "TG CPGET आवेदन और काउंसलिंग"],
  "DOST Degree Online Services": ["DOST డిగ్రీ ఆన్‌లైన్ సేవలు", "DOST डिग्री ऑनलाइन सेवाएं"],
  "TS SSC (10th) Results & Memo": ["TS SSC (10వ) ఫలితాలు & మెమో", "TS SSC (10वीं) परिणाम और मेमो"],
  "TS Inter (11th/12th) Results & Memo": ["TS ఇంటర్ (11/12వ) ఫలితాలు & మెమో", "TS इंटर (11वीं/12वीं) परिणाम और मेमो"],
  "RGUKT Basar IIIT Application": ["RGUKT బాసర IIIT దరఖాస్తు", "RGUKT बासर IIIT आवेदन"],
  "TG EAPCET / EAMCET Application": ["TG EAPCET / EAMCET దరఖాస్తు", "TG EAPCET / EAMCET आवेदन"],
  "TG ICET (MBA/MCA) Application": ["TG ICET (MBA/MCA) దరఖాస్తు", "TG ICET (MBA/MCA) आवेदन"],
  "Gruha Jyothi (200 Units Free)": ["గృహ జ్యోతి (200 యూనిట్లు ఉచితం)", "गृह ज्योति (200 यूनिट मुफ़्त)"],
  "Mahalakshmi / Gas ₹500 Subsidy": ["మహాలక్ష్మి / గ్యాస్ ₹500 సబ్సిడీ", "महालक्ष्मी / गैस ₹500 सब्सिडी"],
  "Praja Palana Six Guarantees Status": ["ప్రజా పాలన ఆరు గ్యారెంటీల స్థితి", "प्रजा पालन छह गारंटी स्थिति"],
  "PM-Kisan e-KYC Verification": ["PM-కిసాన్ ఈ-KYC వెరిఫికేషన్", "PM-किसान ई-KYC सत्यापन"],
  "New Farmer Registration": ["కొత్త రైతు నమోదు", "नया किसान पंजीकरण"],
  "Installment & Beneficiary Status": ["విడత & లబ్ధిదారుని స్థితి", "किस्त और लाभार्थी स्थिति"],
  "IFMIS Monthly Pay Slip Download": ["IFMIS నెలవారీ పే స్లిప్ డౌన్‌లోడ్", "IFMIS मासिक वेतन पर्ची डाउनलोड"],
  "TSGLI Policy Bond & Loan Status": ["TSGLI పాలసీ బాండ్ & లోన్ స్థితి", "TSGLI पॉलिसी बांड और ऋण स्थिति"],
  "GPF Annual Slip / CPS PRAN View": ["GPF వార్షిక స్లిప్ / CPS PRAN వీక్షణ", "GPF वार्षिक पर्ची / CPS PRAN दृश्य"],
  "IGRS Encumbrance Certificate Search": ["IGRS ఎన్‌కంబరెన్స్ సర్టిఫికెట్ శోధన", "IGRS भार प्रमाणपत्र (EC) खोज"],
  "Property Market Value Check": ["ఆస్తి మార్కెట్ విలువ తనిఖీ", "संपत्ति बाज़ार मूल्य जाँच"],
  "Deed Registration Slot Booking": ["దస్తావేజు రిజిస్ట్రేషన్ స్లాట్ బుకింగ్", "विलेख पंजीकरण स्लॉट बुकिंग"],
  "Firm / Society Online Registration": ["ఫర్మ్ / సొసైటీ ఆన్‌లైన్ నమోదు", "फर्म / सोसायटी ऑनलाइन पंजीकरण"],
  "TS ePASS Scholarship Fresh / Renewal": ["TS ePASS స్కాలర్‌షిప్ కొత్త / పునరుద్ధరణ", "TS ePASS छात्रवृत्ति नया / नवीनीकरण"],
  "TGSRTC Student Bus Pass": ["TGSRTC విద్యార్థి బస్సు పాస్", "TGSRTC छात्र बस पास"],
  "ABC / APAAR Academic Bank ID": ["ABC / APAAR అకాడెమిక్ బ్యాంక్ ID", "ABC / APAAR शैक्षणिक बैंक ID"],
  "DigiLocker Marks Memo Fetch": ["డిజిలాకర్ మార్క్స్ మెమో సేకరణ", "डिजिलॉकर अंक तालिका प्राप्ति"],
  "Bharat Gas Refill & e-KYC": ["భారత్ గ్యాస్ రీఫిల్ & ఈ-KYC", "भारत गैस रिफिल और ई-KYC"],
  "HP Gas Refill & e-KYC": ["HP గ్యాస్ రీఫిల్ & ఈ-KYC", "HP गैस रिफिल और ई-KYC"],
  "Indane Gas Refill & e-KYC": ["ఇండేన్ గ్యాస్ రీఫిల్ & ఈ-KYC", "इंडेन गैस रिफिल और ई-KYC"],
  "New PAN Card (Form 49A / e-PAN)": ["కొత్త PAN కార్డు (ఫారం 49A / ఈ-PAN)", "नया PAN कार्ड (फॉर्म 49A / ई-PAN)"],
  "PAN Correction / Reprint": ["PAN సవరణ / రీప్రింట్", "PAN सुधार / पुनर्मुद्रण"],
  "PAN–Aadhaar Link Status & Filing": ["PAN–ఆధార్ లింక్ స్థితి & ఫైలింగ్", "PAN–आधार लिंक स्थिति और फाइलिंग"],
  "TGNPDCL Electricity Bill Payment": ["TGNPDCL విద్యుత్ బిల్లు చెల్లింపు", "TGNPDCL बिजली बिल भुगतान"],
  "TGSPDCL Electricity Bill Payment": ["TGSPDCL విద్యుత్ బిల్లు చెల్లింపు", "TGSPDCL बिजली बिल भुगतान"],
  "Property Tax Payment (PTIN)": ["ఆస్తి పన్ను చెల్లింపు (PTIN)", "संपत्ति कर भुगतान (PTIN)"],
  "HMWSSB Water Bill / New Tap": ["HMWSSB నీటి బిల్లు / కొత్త నల్లా", "HMWSSB पानी बिल / नया नल"],
  "TG-bPASS Building Permission": ["TG-bPASS భవన నిర్మాణ అనుమతి", "TG-bPASS भवन अनुमति"],
  "Vacant Land / Self Assessment": ["ఖాళీ భూమి / స్వీయ మదింపు", "रिक्त भूमि / स्व-आकलन"],
  "FSC Ration Card Status Search": ["FSC రేషన్ కార్డు స్థితి శోధన", "FSC राशन कार्ड स्थिति खोज"],
  "Ration Member e-KYC Check": ["రేషన్ సభ్యుల ఈ-KYC తనిఖీ", "राशन सदस्य ई-KYC जाँच"],
  "Fair Price Shop Portability Info": ["రేషన్ షాప్ పోర్టబిలిటీ వివరాలు", "उचित मूल्य दुकान पोर्टेबिलिटी जानकारी"],
  "Aasara / Cheyutha Pension Status": ["ఆసరా / చేయూత పెన్షన్ స్థితి", "आसरा / चेयुथा पेंशन स्थिति"],
  "Digital Life Certificate (Jeevan Pramaan)": ["డిజిటల్ లైఫ్ సర్టిఫికెట్ (జీవన్ ప్రమాణ్)", "डिजिटल जीवन प्रमाण पत्र (जीवन प्रमाण)"],
  "Pension Hold / Bank Issue Grievance": ["పెన్షన్ నిలిపివేత / బ్యాంక్ ఫిర్యాదు", "पेंशन रुकावट / बैंक शिकायत"],
  "e-Shram Unorganized Worker Card": ["ఈ-శ్రమ్ కార్మిక కార్డు", "ई-श्रम असंगठित श्रमिक कार्ड"],
  "Shops & Est. Annual Renewal": ["దుకాణాలు & సంస్థల వార్షిక పునరుద్ధరణ", "दुकान और प्रतिष्ठान वार्षिक नवीनीकरण"],
  "BOCW Worker Card Renewal": ["BOCW కార్మిక కార్డు పునరుద్ధరణ", "BOCW श्रमिक कार्ड नवीनीकरण"],
  "Weighing Scale Verification & Stamp": ["తూకం యంత్రం వెరిఫికేషన్ & స్టాంప్", "तौल मशीन सत्यापन और मुहर"],
  "Packaged Commodity Registration": ["ప్యాకేజ్డ్ వస్తువుల నమోదు", "पैक्ड वस्तु पंजीकरण"],
  "Dealer / Repairer License Renewal": ["డీలర్ / రిపేరర్ లైసెన్స్ పునరుద్ధరణ", "डीलर / मरम्मतकर्ता लाइसेंस नवीनीकरण"],
  "Provisional Fire NOC Application": ["తాత్కాలిక అగ్నిమాపక NOC దరఖాస్తు", "अस्थायी अग्नि NOC आवेदन"],
  "Fire Occupancy NOC Renewal": ["అగ్నిమాపక NOC పునరుద్ధరణ", "अग्नि अधिभोग NOC नवीनीकरण"],
  "Employment Exchange New Registration": ["ఉపాధి కేంద్రం కొత్త నమోదు", "रोज़गार कार्यालय नया पंजीकरण"],
  "Employment Card Renewal": ["ఉపాధి కార్డు పునరుద్ధరణ", "रोज़गार कार्ड नवीनीकरण"],
  "National Career Service (NCS) ID": ["నేషనల్ కెరీర్ సర్వీస్ (NCS) ID", "राष्ट्रीय करियर सेवा (NCS) ID"],
  "Rythu Bharosa / Bandhu Status": ["రైతు భరోసా / బంధు స్థితి", "रैयत भरोसा / बंधु स्थिति"],
  "Soil Health Card Lookup": ["సాయిల్ హెల్త్ కార్డు శోధన", "मृदा स्वास्थ्य कार्ड खोज"],
  "Crop Insurance (PMFBY) Status": ["పంట బీమా (PMFBY) స్థితి", "फसल बीमा (PMFBY) स्थिति"],
  "Seed / Tractor Subsidy Application": ["విత్తన / ట్రాక్టర్ సబ్సిడీ దరఖాస్తు", "बीज / ट्रैक्टर सब्सिडी आवेदन"],

  // Document Locker Categories & Common Documents
  "Identity & Personal": ["గుర్తింపు & వ్యక్తిగతం", "पहचान और व्यक्तिगत"],
  "Core government identity proofs, photos, and personal KYC records": [
    "ప్రధాన ప్రభుత్వ గుర్తింపు పత్రాలు, ఫోటోలు మరియు వ్యక్తిగత KYC రికార్డులు",
    "प्रमुख सरकारी पहचान प्रमाण, फ़ोटो और व्यक्तिगत KYC रिकॉर्ड",
  ],
  "Vehicles & Travel": ["వాహనాలు & ప్రయాణం", "वाहन और यात्रा"],
  "Transport licenses, vehicle papers, insurance, and passport files": [
    "రవాణా లైసెన్సులు, వాహన పత్రాలు, బీమా మరియు పాస్‌పోర్ట్ ఫైళ్లు",
    "परिवहन लाइसेंस, वाहन दस्तावेज़, बीमा और पासपोर्ट फ़ाइलें",
  ],
  "Academic & Education": ["విద్య & అకాడెమిక్", "शिक्षा और शैक्षणिक"],
  "School, intermediate, degree, entrance, and scholarship certificates": [
    "పాఠశాల, ఇంటర్మీడియట్, డిగ్రీ, ప్రవేశ పరీక్ష మరియు స్కాలర్‌షిప్ సర్టిఫికెట్లు",
    "स्कूल, इंटरमीडिएट, डिग्री, प्रवेश और छात्रवृत्ति प्रमाण पत्र",
  ],
  "Family, Civil & Status": ["కుటుంబం, పౌర & హోదా", "परिवार, नागरिक और स्थिति"],
  "Ration card, caste/income certificates, marriage and civil status proofs": [
    "రేషన్ కార్డు, కుల/ఆదాయ సర్టిఫికెట్లు, వివాహం మరియు పౌర స్థితి పత్రాలు",
    "राशन कार्ड, जाति/आय प्रमाण पत्र, विवाह और नागरिक स्थिति प्रमाण",
  ],
  "Employment & Professional": ["ఉద్యోగం & వృత్తిపరమైన", "रोज़गार और व्यावसायिक"],
  "Salary, service, labour card, trade license, and employment records": [
    "జీతం, సర్వీస్, కార్మిక కార్డు, ట్రేడ్ లైసెన్స్ మరియు ఉద్యోగ రికార్డులు",
    "वेतन, सेवा, श्रमिक कार्ड, व्यापार लाइसेंस और रोज़गार रिकॉर्ड",
  ],
  "Financial & Property": ["ఆర్థిక & ఆస్తి", "वित्तीय और संपत्ति"],
  "Bank passbooks, land records, tax receipts, utility bills, and deeds": [
    "బ్యాంక్ పాస్‌బుక్‌లు, భూమి రికార్డులు, పన్ను రసీదులు, యుటిలిటీ బిల్లులు మరియు దస్తావేజులు",
    "बैंक पासबुक, भूमि रिकॉर्ड, कर रसीदें, उपयोगिता बिल और विलेख",
  ],
  "Aadhaar Card": ["ఆధార్ కార్డు", "आधार कार्ड"],
  "Aadhaar Card (Front)": ["ఆధార్ కార్డు (ముందు)", "आधार कार्ड (आगे)"],
  "Aadhaar Card (Back)": ["ఆధార్ కార్డు (వెనుక)", "आधार कार्ड (पीछे)"],
  "PAN Card": ["PAN కార్డు", "PAN कार्ड"],
  "Voter ID (EPIC Card)": ["ఓటర్ ID (EPIC కార్డు)", "मतदाता ID (EPIC कार्ड)"],
  "Passport Size Photograph": ["పాస్‌పోర్ట్ సైజ్ ఫోటోగ్రాఫ్", "पासपोर्ट साइज फ़ोटोग्राफ़"],
  "Passport Size Photo": ["పాస్‌పోర్ట్ సైజ్ ఫోటో", "पासपोर्ट साइज फ़ोटो"],
  "Specimen Signature": ["సంతకం నమూనా", "हस्ताक्षर नमूना"],
  "Signature": ["సంతకం", "हस्ताक्षर"],
  "Add Alternate Document": ["ప్రత్యామ్నాయ పత్రాన్ని జోడించండి", "वैकल्पिक दस्तावेज़ जोड़ें"],
  "Upload": ["అప్‌లోడ్ చేయండి", "अपलोड करें"],
  "Preview": ["చూడండి", "पूर्वावलोकन"],
  "Download": ["డౌన్‌లోడ్ చేయండి", "डाउनलोड करें"],
  "Delete": ["తొలగించండి", "हटाएँ"],
  "Clear All": ["అన్నీ క్లియర్ చేయండి", "सभी साफ़ करें"],
  "Empty": ["ఖాళీ", "खाली"],
  "Saved": ["సేవ్ చేయబడింది", "सहेजा गया"],

  // History & Payments Table
  "My Submitted Applications": ["నా సమర్పించిన దరఖాస్తులు", "मेरे जमा किए गए आवेदन"],
  "Payment Transactions": ["చెల్లింపు లావాదేవీలు", "भुगतान लेन-देन"],
  "App ID": ["దరఖాస్తు ID", "आवेदन ID"],
  "Txn ID": ["లావాదేవీ ID", "लेन-देन ID"],
  "Fee": ["రుసుము", "शुल्क"],
  "Method": ["విధానం", "माध्यम"],
  "Date & Time": ["తేదీ & సమయం", "तारीख और समय"],
  "Payment / Receipt": ["చెల్లింపు / రసీదు", "भुगतान / रसीद"],
  "Unassigned (Pool)": ["కేటాయించబడలేదు (పూల్)", "अनियुक्त (पूल)"],
  "No applications submitted yet.": ["ఇంకా దరఖాస్తులు సమర్పించలేదు.", "अभी तक कोई आवेदन जमा नहीं किया गया है।"],
  "No matching applications found.": ["సరిపోలే దరఖాస్తులు కనుగొనబడలేదు.", "कोई मेल खाने वाला आवेदन नहीं मिला।"],
  "No payment transactions yet.": ["ఇంకా చెల్లింపు లావాదేవీలు లేవు.", "अभी कोई भुगतान लेन-देन नहीं है।"],
  "No matching payment transactions.": ["సరిపోలే చెల్లింపు లావాదేవీలు లేవు.", "कोई मेल खाने वाला भुगतान लेन-देन नहीं है।"],

  // Application Status Badges
  "Pending": ["పెండింగ్", "लंबित"],
  "Accepted": ["స్వీకరించబడింది", "स्वीकृत"],
  "In Progress": ["ప్రగతిలో ఉంది", "प्रगति पर"],
  "Completed": ["పూర్తయింది", "पूर्ण"],
  "Rejected": ["తిరస్కరించబడింది", "अस्वीकृत"],
  "Success": ["విజయం", "सफल"],
  "Failed": ["విఫలమైంది", "विफल"],
  "Paid": ["చెల్లించబడింది", "भुगतान किया"],
  "Unpaid": ["చెల్లించలేదు", "अदत्त"],

  // Service Application View & Payment Modal
  "MSN Payment Gateway": ["MSN చెల్లింపు గేట్‌వే", "MSN भुगतान गेटवे"],
  "Payable Amount": ["చెల్లించవలసిన మొత్తం", "देय राशि"],
  "Zero convenience surcharge": ["అదనపు సర్‌చార్జ్ లేదు", "कोई अतिरिक्त शुल्क नहीं"],
  "Net Banking": ["నెట్ బ్యాంకింగ్", "नेट बैंकिंग"],
  "Debit/Credit Card": ["డెబిట్/క్రెడిట్ కార్డు", "डेबिट/क्रेडिट कार्ड"],
  "Supporting Proof": ["మద్దతు పత్రం", "सहायक प्रमाण"],
  "Production Security Architecture": ["భద్రతా నిర్మాణం", "सुरक्षा आर्किटेक्चर"],
  "Initializing MSN Communication & MeeSeva Portal...": [
    "MSN కమ్యూనికేషన్ & మీసేవ పోర్టల్ ప్రారంభమవుతోంది...",
    "MSN कम्युनिकेशन और मीसेवा पोर्टल प्रारंभ हो रहा है...",
  ],
  "Live Operator Message": ["లైవ్ ఆపరేటర్ సందేశం", "लाइव ऑपरेटर संदेश"],
  "Work Completed Alert": ["పని పూర్తయిన అలర్ట్", "कार्य पूर्ण सूचना"],
  "Your work has been completed.": ["మీ పని పూర్తయింది.", "आपका कार्य पूर्ण हो गया है।"],
  "Reply directly to operator...": ["ఆపరేటర్‌కు నేరుగా ప్రత్యుత్తరం ఇవ్వండి...", "ऑपरेटर को सीधे उत्तर दें..."],
  "Reply": ["ప్రత్యుత్తరం", "उत्तर"],
  "Submit Application": ["దరఖాస్తు సమర్పించండి", "आवेदन जमा करें"],
  "Submitting...": ["సమర్పిస్తోంది...", "जमा हो रहा है..."],
  "Applicant Details": ["దరఖాస్తుదారు వివరాలు", "आवेदक विवरण"],
  "Jurisdiction & Address": ["పరిధి & చిరునామా", "क्षेत्राधिकार और पता"],
  "Required Documents": ["అవసరమైన పత్రాలు", "आवश्यक दस्तावेज़"],
  "District": ["జిల్లా", "ज़िला"],
  "Mandal": ["మండలం", "मंडल"],
  "Village / Locality": ["గ్రామం / ప్రాంతం", "गाँव / इलाका"],
  "PIN Code": ["పిన్ కోడ్", "पिन कोड"],
  "House No / Street / Colony": ["ఇంటి నంబర్ / వీధి / కాలనీ", "मकान नं. / गली / कॉलोनी"],
  "Additional Notes": ["అదనపు గమనికలు", "अतिरिक्त नोट्स"],
  "Optional": ["ఐచ్ఛికం", "वैकल्पिक"],
  "Required": ["తప్పనిసరి", "आवश्यक"],
  "Vault": ["వాల్ట్", "वॉल्ट"],
  "Choose from Vault": ["వాల్ట్ నుండి ఎంచుకోండి", "वॉल्ट से चुनें"],
  "Pay Now": ["ఇప్పుడే చెల్లించండి", "अभी भुगतान करें"],
  "Processing...": ["ప్రాసెస్ అవుతోంది...", "प्रक्रिया चल रही है..."],
  "Close": ["మూసివేయండి", "बंद करें"],
  "Cancel": ["రద్దు చేయండి", "रद्द करें"],
  "You": ["మీరు", "आप"],
  "Verified": ["ధృవీకరించబడింది", "सत्यापित"],
  "All caught up": ["అన్నీ చదవబడినవి", "सभी पढ़े गए"],
};

/**
 * Word-level fallback dictionary for dynamic text, descriptions, and instructions
 * not already matched by an exact phrase or template pattern.
 */
const WORD_DICT: Record<string, DictPair> = {
  application: ["దరఖాస్తు", "आवेदन"],
  applications: ["దరఖాస్తులు", "आवेदन"],
  apply: ["దరఖాస్తు చేయండి", "आवेदन करें"],
  certificate: ["ధృవీకరణ పత్రం", "प्रमाण पत्र"],
  certificates: ["ధృవీకరణ పత్రాలు", "प्रमाण पत्र"],
  service: ["సేవ", "सेवा"],
  services: ["సేవలు", "सेवाएं"],
  official: ["అధికారిక", "आधिकारिक"],
  government: ["ప్రభుత్వ", "सरकारी"],
  portal: ["పోర్టల్", "पोर्टल"],
  online: ["ఆన్‌లైన్", "ऑनलाइन"],
  download: ["డౌన్‌లోడ్", "डाउनलोड"],
  upload: ["అప్‌లోడ్", "अपलोड"],
  status: ["స్థితి", "स्थिति"],
  check: ["తనిఖీ", "जाँच"],
  search: ["శోధన", "खोज"],
  payment: ["చెల్లింపు", "भुगतान"],
  payments: ["చెల్లింపులు", "भुगतान"],
  receipt: ["రసీదు", "रसीद"],
  receipts: ["రసీదులు", "रसीदें"],
  document: ["పత్రం", "दस्तावेज़"],
  documents: ["పత్రాలు", "दस्तावेज़"],
  verification: ["వెరిఫికేషన్", "सत्यापन"],
  verify: ["ధృవీకరించండి", "सत्यापित करें"],
  update: ["అప్‌డేట్", "अपडेट"],
  updates: ["అప్‌డేట్‌లు", "अपडेट"],
  renewal: ["పునరుద్ధరణ", "नवीनीकरण"],
  renew: ["పునరుద్ధరించండి", "नवीनीकरण करें"],
  registration: ["నమోదు", "पंजीकरण"],
  register: ["నమోదు చేయండి", "पंजीकरण करें"],
  new: ["కొత్త", "नया"],
  fresh: ["కొత్త", "नया"],
  correction: ["సవరణ", "सुधार"],
  address: ["చిరునామా", "पता"],
  name: ["పేరు", "नाम"],
  phone: ["ఫోన్", "फ़ोन"],
  mobile: ["మొబైల్", "मोबाइल"],
  email: ["ఈమెయిల్", "ईमेल"],
  number: ["నంబర్", "नंबर"],
  date: ["తేదీ", "तारीख"],
  time: ["సమయం", "समय"],
  amount: ["మొత్తం", "राशि"],
  fee: ["రుసుము", "शुल्क"],
  bill: ["బిల్లు", "बिल"],
  bills: ["బిల్లులు", "बिल"],
  tax: ["పన్ను", "कर"],
  card: ["కార్డు", "कार्ड"],
  cards: ["కార్డులు", "कार्ड"],
  booking: ["బుకింగ్", "बुकिंग"],
  slot: ["స్లాట్", "स्लॉट"],
  appointment: ["అపాయింట్‌మెంట్", "अपॉइंटमेंट"],
  family: ["కుటుంబం", "परिवार"],
  member: ["సభ్యుడు", "सदस्य"],
  members: ["సభ్యులు", "सदस्य"],
  income: ["ఆదాయం", "आय"],
  caste: ["కులం", "जाति"],
  birth: ["జననం", "जन्म"],
  death: ["మరణం", "मृत्यु"],
  property: ["ఆస్తి", "संपत्ति"],
  land: ["భూమి", "भूमि"],
  farmer: ["రైతు", "किसान"],
  farmers: ["రైతులు", "किसान"],
  student: ["విద్యార్థి", "छात्र"],
  students: ["విద్యార్థులు", "छात्र"],
  scholarship: ["స్కాలర్‌షిప్", "छात्रवृत्ति"],
  pension: ["పెన్షన్", "पेंशन"],
  subsidy: ["సబ్సిడీ", "सब्सिडी"],
  scheme: ["పథకం", "योजना"],
  schemes: ["పథకాలు", "योजनाएं"],
  license: ["లైసెన్స్", "लाइसेंस"],
  licence: ["లైసెన్స్", "लाइसेंस"],
  vehicle: ["వాహనం", "वाहन"],
  water: ["నీరు", "पानी"],
  electricity: ["విద్యుత్", "बिजली"],
  power: ["విద్యుత్", "बिजली"],
  gas: ["గ్యాస్", "गैस"],
  police: ["పోలీస్", "पुलिस"],
  office: ["కార్యాలయం", "कार्यालय"],
  visit: ["సందర్శించండి", "जाएं"],
  department: ["విభాగం", "विभाग"],
  category: ["వర్గం", "श्रेणी"],
  categories: ["వర్గాలు", "श्रेणियां"],
  records: ["రికార్డులు", "रिकॉर्ड"],
  record: ["రికార్డు", "रिकॉर्ड"],
  saved: ["సేవ్ చేయబడింది", "सहेजा गया"],
  save: ["సేవ్ చేయండి", "सहेजें"],
  delete: ["తొలగించండి", "हटाएँ"],
  clear: ["క్లియర్", "साफ़"],
  back: ["వెనుకకు", "वापस"],
  next: ["తరువాత", "आगे"],
  submit: ["సమర్పించండి", "जमा करें"],
  cancel: ["రద్దు చేయండి", "रद्द करें"],
  close: ["మూసివేయండి", "बंद करें"],
  print: ["ప్రింట్", "प्रिंट"],
  help: ["సహాయం", "सहायता"],
  support: ["మద్దతు", "समर्थन"],
  operator: ["ఆపరేటర్", "ऑपरेटर"],
  owner: ["ఓనర్", "ओनर"],
  customer: ["కస్టమర్", "ग्राहक"],
  citizen: ["పౌరుడు", "नागरिक"],
  message: ["సందేశం", "संदेश"],
  messages: ["సందేశాలు", "संदेश"],
  reply: ["ప్రత్యుత్తరం", "उत्तर"],
  send: ["పంపండి", "भेजें"],
  history: ["చరిత్ర", "इतिहास"],
  pending: ["పెండింగ్", "लंबित"],
  accepted: ["స్వీకరించబడింది", "स्वीकृत"],
  completed: ["పూర్తయింది", "पूर्ण"],
  rejected: ["తిరస్కరించబడింది", "अस्वीकृत"],
  paid: ["చెల్లించబడింది", "भुगतान किया"],
  unpaid: ["చెల్లించలేదు", "अदत्त"],
  required: ["తప్పనిసరి", "आवश्यक"],
  optional: ["ఐచ్ఛికం", "वैकल्पिक"],
  details: ["వివరాలు", "विवरण"],
  info: ["సమాచారం", "जानकारी"],
  track: ["ట్రాక్", "ट्रैक"],
  instant: ["తక్షణ", "तुरंत"],
  annual: ["వార్షిక", "वार्षिक"],
  monthly: ["నెలవారీ", "मासिक"],
  digital: ["డిజిటల్", "डिजिटल"],
  safe: ["సురక్షితం", "सुरक्षित"],
  secure: ["సురక్షితమైన", "सुरक्षित"],
  valid: ["చెల్లుబాటు", "वैध"],
  enter: ["నమోదు చేయండి", "दर्ज करें"],
  select: ["ఎంచుకోండి", "चुनें"],
  view: ["చూడండి", "देखें"],
  open: ["తెరవండి", "खोलें"],
  copy: ["కాపీ", "कॉपी"],
  copied: ["కాపీ చేయబడింది", "कॉपी हो गया"],
  no: ["లేదు", "नहीं"],
  matching: ["సరిపోలే", "मेल खाने वाली"],
  found: ["కనుగొనబడింది", "मिला"],
  showing: ["చూపిస్తోంది", "दिखाया जा रहा है"],
  days: ["రోజులు", "दिन"],
  day: ["రోజు", "दिन"],
  mins: ["నిమిషాలు", "मिनट"],
  hour: ["గంట", "घंटा"],
  hours: ["గంటలు", "घंटे"],
  max: ["గరిష్టం", "अधिकतम"],
  bank: ["బ్యాంక్", "बैंक"],
  account: ["ఖాతా", "खाता"],
  proof: ["రుజువు", "प्रमाण"],
  photo: ["ఫోటో", "फ़ोटो"],
  signature: ["సంతకం", "हस्ताक्षर"],
  passbook: ["పాస్‌బుక్", "पासबुक"],
  school: ["పాఠశాల", "स्कूल"],
  college: ["కళాశాల", "कॉलेज"],
  exam: ["పరీక్ష", "परीक्षा"],
  results: ["ఫలితాలు", "परिणाम"],
  passport: ["పాస్‌పోర్ట్", "पासपोर्ट"],
  voter: ["ఓటర్", "मतदाता"],
  ration: ["రేషన్", "राशन"],
  aadhaar: ["ఆధార్", "आधार"],
  telangana: ["తెలంగాణ", "तेलंगाना"],
  india: ["భారతదేశం", "भारत"],
  village: ["గ్రామం", "गाँव"],
  district: ["జిల్లా", "ज़िला"],
  mandal: ["మండలం", "मंडल"],
  street: ["వీధి", "गली"],
  house: ["ఇల్లు", "मकान"],
  notes: ["గమనికలు", "नोट्स"],
  note: ["గమనిక", "नोट"],
  instructions: ["సూచనలు", "निर्देश"],
  guidelines: ["మార్గదర్శకాలు", "दिशानिर्देश"],
  processing: ["ప్రాసెసింగ్", "प्रक्रिया"],
  submitted: ["సమర్పించబడింది", "जमा किया गया"],
  unavailable: ["అందుబాటులో లేదు", "अनुपलब्ध"],
  error: ["లోపం", "त्रुटि"],
  warning: ["హెచ్చరిక", "चेतावनी"],
  success: ["విజయం", "सफल"],
  active: ["యాక్టివ్", "सक्रिय"],
  session: ["సెషన్", "सत्र"],
  loading: ["లోడ్ అవుతోంది", "लोड हो रहा है"],
  free: ["ఉచితం", "मुफ़्त"],
  loan: ["రుణం", "ऋण"],
  insurance: ["బీమా", "बीमा"],
  crop: ["పంట", "फसल"],
  seed: ["విత్తనం", "बीज"],
  soil: ["మట్టి", "मिट्टी"],
  fire: ["అగ్ని", "अग्नि"],
  labour: ["కార్మిక", "श्रम"],
  worker: ["కార్మికుడు", "श्रमिक"],
  employment: ["ఉపాధి", "रोज़गार"],
  municipal: ["మున్సిపల్", "नगर पालिका"],
  resident: ["నివాసి", "निवासी"],
  residential: ["నివాస", "आवासीय"],
  commercial: ["వాణిజ్య", "वाणिज्यिक"],
  building: ["భవనం", "भवन"],
  link: ["లింక్", "लिंक"],
  tracking: ["ట్రాకింగ్", "ट्रैकिंग"],
  transaction: ["లావాదేవీ", "लेन-देन"],
  transactions: ["లావాదేవీలు", "लेन-देन"],
  please: ["దయచేసి", "कृपया"],
  your: ["మీ", "आपका"],
  for: ["కోసం", "के लिए"],
  and: ["మరియు", "और"],
  with: ["తో", "के साथ"],
  from: ["నుండి", "से"],
  to: ["కి", "को"],
  in: ["లో", "में"],
  or: ["లేదా", "या"],
  all: ["అన్నీ", "सभी"],
  only: ["మాత్రమే", "केवल"],
  here: ["ఇక్కడ", "यहाँ"],
  now: ["ఇప్పుడు", "अभी"],
};

// Lowercase exact lookup map for case-insensitive matching
const PHRASE_LOWER_MAP = new Map<string, DictPair>();
for (const [k, v] of Object.entries(PHRASE_DICT)) {
  PHRASE_LOWER_MAP.set(k.toLowerCase(), v);
}

// Pre-sort multi-word phrases longest-first for partial replacement inside dynamic sentences
const SORTED_PHRASE_KEYS = Object.keys(PHRASE_DICT)
  .filter((k) => k.length >= 6 && k.includes(" "))
  .sort((a, b) => b.length - a.length);

const INDIC_SCRIPT_RE = /[\u0C00-\u0C7F\u0900-\u097F]/;
const LATIN_LETTER_RE = /[A-Za-z]/;
const EMAIL_OR_URL_RE = /^(https?:\/\/|www\.|mailto:|tel:|[^\s@]+@[^\s@]+\.[^\s@]+$)/i;
const ID_ONLY_RE = /^(MSN-\d{4}-\d+|TXN-[A-Z0-9]+|TMSG-[A-Z0-9-]+|USR-[A-Z0-9-]+|[\d₹,.\s:/+-]+)$/i;

function pick(pair: DictPair, lang: Exclude<Language, "en">): string {
  return lang === "te" ? pair[0] : pair[1];
}

function translateTemplates(trimmed: string, lang: Exclude<Language, "en">): string | null {
  let m: RegExpMatchArray | null;

  // "Showing 5 matching categories (12 services)"
  m = trimmed.match(/^Showing (\d+) matching categories \((\d+) services\)$/i);
  if (m) {
    return lang === "te"
      ? `${m[1]} సరిపోలే వర్గాలు (${m[2]} సేవలు) చూపిస్తోంది`
      : `${m[1]} मेल खाने वाली श्रेणियाँ (${m[2]} सेवाएं) दिखाई जा रही हैं`;
  }

  // "1 Service" / "4 Services"
  m = trimmed.match(/^(\d+) Services?$/i);
  if (m) {
    return lang === "te"
      ? `${m[1]} ${m[1] === "1" ? "సేవ" : "సేవలు"}`
      : `${m[1]} ${m[1] === "1" ? "सेवा" : "सेवाएं"}`;
  }

  // "2 / 9 Saved"
  m = trimmed.match(/^(\d+)\s*\/\s*(\d+)\s+Saved$/i);
  if (m) {
    return lang === "te" ? `${m[1]} / ${m[2]} సేవ్ అయినవి` : `${m[1]} / ${m[2]} सहेजे गए`;
  }

  // "3 Records" / "3 Paid" / "3 Messages"
  m = trimmed.match(/^(\d+)\s+Records?$/i);
  if (m) return lang === "te" ? `${m[1]} రికార్డులు` : `${m[1]} रिकॉर्ड`;

  m = trimmed.match(/^(\d+)\s+Paid$/i);
  if (m) return lang === "te" ? `${m[1]} చెల్లించినవి` : `${m[1]} भुगतान किए गए`;

  m = trimmed.match(/^(\d+)\s+Messages?$/i);
  if (m) return lang === "te" ? `${m[1]} సందేశాలు` : `${m[1]} संदेश`;

  m = trimmed.match(/^(\d+)\s+Sent$/i);
  if (m) return lang === "te" ? `${m[1]} పంపినవి` : `${m[1]} भेजे गए`;

  m = trimmed.match(/^(\d+)\s+Threads?$/i);
  if (m) return lang === "te" ? `${m[1]} థ్రెడ్లు` : `${m[1]} थ्रेड`;

  // "Pay ₹120"
  m = trimmed.match(/^Pay\s+(₹[\d,]+)$/i);
  if (m) return lang === "te" ? `${m[1]} చెల్లించండి` : `${m[1]} भुगतान करें`;

  // "Paying for X (MSN-...)"
  m = trimmed.match(/^Paying for (.+) \(([^)]+)\)$/i);
  if (m) {
    const svc = translateSegment(m[1], lang);
    return lang === "te" ? `${svc} (${m[2]}) కోసం చెల్లింపు` : `${svc} (${m[2]}) के लिए भुगतान`;
  }

  // "X Days" / "X Mins" / "X Hour"
  m = trimmed.match(/^(\d+)\s+Days?$/i);
  if (m) return lang === "te" ? `${m[1]} రోజులు` : `${m[1]} दिन`;
  m = trimmed.match(/^(\d+)\s+Mins?$/i);
  if (m) return lang === "te" ? `${m[1]} నిమిషాలు` : `${m[1]} मिनट`;
  m = trimmed.match(/^(\d+)\s+Hours?$/i);
  if (m) return lang === "te" ? `${m[1]} గంటలు` : `${m[1]} घंटे`;

  // "PDF, JPG, PNG (Max 5 MB)"
  m = trimmed.match(/^PDF, JPG, PNG \(Max (\d+ MB)\)$/i);
  if (m) {
    return lang === "te" ? `PDF, JPG, PNG (గరిష్టం ${m[1]})` : `PDF, JPG, PNG (अधिकतम ${m[1]})`;
  }

  // "From: X" / "To: X" / "Operator: X" / "Helpline: X"
  m = trimmed.match(/^(From|To|Operator|Helpline):\s*(.+)$/i);
  if (m) {
    const labelMap: Record<string, DictPair> = {
      from: ["నుండి", "से"],
      to: ["కి", "को"],
      operator: ["ఆపరేటర్", "ऑपरेटर"],
      helpline: ["హెల్ప్‌లైన్", "हेल्पलाइन"],
    };
    return `${pick(labelMap[m[1].toLowerCase()], lang)}: ${m[2]}`;
  }

  // "X Live Update(s)"
  m = trimmed.match(/^(\d+)\s+Live Updates?$/i);
  if (m) return lang === "te" ? `${m[1]} లైవ్ అప్‌డేట్‌లు` : `${m[1]} लाइव अपडेट`;

  // "Language: X"
  m = trimmed.match(/^Language:\s*(.+)$/i);
  if (m) return lang === "te" ? `భాష: ${m[1]}` : `भाषा: ${m[1]}`;

  return null;
}

function translateSegment(segment: string, lang: Exclude<Language, "en">): string {
  const lead = segment.match(/^\s*/)?.[0] ?? "";
  const trail = segment.match(/\s*$/)?.[0] ?? "";
  const trimmed = segment.trim();

  if (!trimmed) return segment;
  if (!LATIN_LETTER_RE.test(trimmed)) return segment;
  // Already in Telugu or Devanagari — do not re-translate
  if (INDIC_SCRIPT_RE.test(trimmed)) return segment;
  if (EMAIL_OR_URL_RE.test(trimmed) || ID_ONLY_RE.test(trimmed)) return segment;

  // 1) Exact match
  const exact = PHRASE_DICT[trimmed] ?? PHRASE_LOWER_MAP.get(trimmed.toLowerCase());
  if (exact) return `${lead}${pick(exact, lang)}${trail}`;

  // 2) Template patterns
  const templated = translateTemplates(trimmed, lang);
  if (templated) return `${lead}${templated}${trail}`;

  // 3) Match ignoring trailing colon / ellipsis / period
  const punctMatch = trimmed.match(/^(.*?)([:.!?…])$/);
  if (punctMatch) {
    const core = punctMatch[1].trim();
    const punct = punctMatch[2];
    const coreHit = PHRASE_DICT[core] ?? PHRASE_LOWER_MAP.get(core.toLowerCase());
    if (coreHit) return `${lead}${pick(coreHit, lang)}${punct}${trail}`;
  }

  // 4) Substring replacement for known multi-word phrases, then word-by-word fallback
  let out = trimmed;
  for (const key of SORTED_PHRASE_KEYS) {
    if (out.toLowerCase().includes(key.toLowerCase())) {
      const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`\\b${escaped}\\b`, "gi");
      out = out.replace(re, pick(PHRASE_DICT[key], lang));
    }
  }

  // Word-by-word pass for remaining standalone English tokens
  // Preserve emails, IDs, URLs, and uppercase acronyms like PAN, UPI, PDF, UIDAI, RTA, etc.
  out = out.replace(/\b[A-Za-z][A-Za-z']*\b/g, (word) => {
    if (word.length <= 4 && word === word.toUpperCase()) return word; // keep acronyms
    const entry = WORD_DICT[word.toLowerCase()];
    return entry ? pick(entry, lang) : word;
  });

  return `${lead}${out}${trail}`;
}

/**
 * Dynamically translates an English string (single-line or multi-line)
 * into Telugu ("te") or Hindi ("hi"), preserving formatting, whitespace,
 * IDs, emails, phone numbers, currency values, and acronyms.
 */
export function translateCustomerText(text: string, lang: Language): string {
  if (lang === "en" || !text) return text;
  if (!LATIN_LETTER_RE.test(text)) return text;

  if (text.includes("\n")) {
    return text
      .split("\n")
      .map((line) => translateSegment(line, lang))
      .join("\n");
  }
  return translateSegment(text, lang);
}
