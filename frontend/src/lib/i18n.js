// Lightweight offline multilingual UI strings & Web Speech API audio alerts.
export const LANGUAGES = [
  { code: 'en', label: 'English', speech: 'en-IN' },
  { code: 'hi', label: 'हिन्दी', speech: 'hi-IN' },
  { code: 'mr', label: 'मराठी', speech: 'mr-IN' },
];

export const STRINGS = {
  en: {
    offlineReady: 'Offline ready',
    onlineConnected: 'Online · Synced',
    verifyMedicine: 'Verify medicine',
    scanQr: 'Scan QR / Barcode',
    enterBatch: 'Enter batch number (e.g. CF25071 or 24460967)',
    checkBatch: 'Check',
    speakAlert: 'Play audio alert',
    notListedDisclaimer:
      'This batch was not found in the available alert database. This does not establish that the medicine is safe or approved.',
    audio: {
      MATCH: 'Warning! This batch matches a CDSCO quality or spurious medicine alert. Do not use or dispense. Quarantine and contact a pharmacist.',
      'NEAR MATCH': 'Caution! This batch closely resembles a listed CDSCO alert. Carefully inspect the product label before use.',
      EXPIRED: 'Warning! This medicine has passed its expiry date. Do not use or dispense.',
      'SUSPICIOUS PACKAGE': 'Caution! This package has a suspicious verification finding. Do not rely on the label alone. Consult a pharmacist.',
      'MANUFACTURER RECORD VERIFIED': 'A matching manufacturer record was found. Note that a QR scan alone does not prove physical authenticity.',
      'NOT LISTED': 'This batch was not found in the available alert database. This does not establish that the medicine is safe or approved.',
      UNREADABLE: 'The label could not be read clearly. Please rescan in good lighting or enter the batch number manually.',
    },
  },
  hi: {
    offlineReady: 'ऑफ़लाइन तैयार',
    onlineConnected: 'ऑनलाइन · सिंक किया गया',
    verifyMedicine: 'दवा सत्यापित करें',
    scanQr: 'QR / बारकोड स्कैन करें',
    enterBatch: 'बैच नंबर दर्ज करें (जैसे CF25071)',
    checkBatch: 'जाँचें',
    speakAlert: 'ऑडियो अलर्ट सुनें',
    notListedDisclaimer:
      'यह बैच उपलब्ध अलर्ट डेटाबेस में नहीं मिला। इसका अर्थ यह नहीं है कि दवा सुरक्षित या स्वीकृत है।',
    audio: {
      MATCH: 'चेतावनी! यह बैच सीडीएससीओ गुणवत्ता अलर्ट से मेल खाता है। कृपया इसका उपयोग या वितरण न करें।',
      'NEAR MATCH': 'सावधान! यह बैच सूचीबद्ध अलर्ट के बहुत करीब है। कृपया लेबल की ध्यान से जाँच करें।',
      EXPIRED: 'चेतावनी! इस दवा की समाप्ति तिथि निकल चुकी है। इसका उपयोग न करें।',
      'SUSPICIOUS PACKAGE': 'सावधान! इस पैकेज में संदिग्ध जानकारी मिली है। कृपया फार्मासिस्ट से सलाह लें।',
      'MANUFACTURER RECORD VERIFIED': 'निर्माता रिकॉर्ड मिल गया। केवल QR स्कैन दवा की सुरक्षा का प्रमाण नहीं है।',
      'NOT LISTED': 'यह बैच उपलब्ध अलर्ट डेटाबेस में नहीं मिला। इसका अर्थ यह नहीं है कि दवा सुरक्षित या स्वीकृत है।',
      UNREADABLE: 'लेबल स्पष्ट रूप से नहीं पढ़ा जा सका। कृपया दोबारा स्कैन करें।',
    },
  },
  mr: {
    offlineReady: 'ऑफलाइन तयार',
    onlineConnected: 'ऑनलाइन · सिंक केले',
    verifyMedicine: 'औषध पडताळा',
    scanQr: 'QR / बारकोड स्कॅन करा',
    enterBatch: 'बॅच क्रमांक टाका (उदा. CF25071)',
    checkBatch: 'तपासा',
    speakAlert: 'ऑडिओ अलर्ट ऐका',
    notListedDisclaimer:
      'हा बॅच उपलब्ध अलर्ट डेटाबेसमध्ये सापडला नाही. याचा अर्थ औषध सुरक्षित किंवा मंजूर आहे असा होत नाही.',
    audio: {
      MATCH: 'इशारा! हा बॅच सीडीएससीओ गुणवत्ता अलर्टशी जुळतो. कृपया हे औषध वापरू नका किंवा देऊ नका.',
      'NEAR MATCH': 'सावध! हा बॅच अलर्ट यादीतील बॅचसारखा दिसतो. कृपया लेबल काळजीपूर्वक तपासा.',
      EXPIRED: 'इशारा! या औषधाची मुदत संपली आहे. याचा वापर करू नका.',
      'SUSPICIOUS PACKAGE': 'सावध! या पॅकेजमध्ये संशयास्पद माहिती आढळली आहे. फार्मासिस्टचा सल्ला घ्या.',
      'MANUFACTURER RECORD VERIFIED': 'निर्माता नोंद सापडली. केवळ QR स्कॅन सुरक्षिततेचा पुरावा नाही.',
      'NOT LISTED': 'हा बॅच उपलब्ध अलर्ट डेटाबेसमध्ये सापडला नाही. याचा अर्थ औषध सुरक्षित किंवा मंजूर आहे असा होत नाही.',
      UNREADABLE: 'लेबल स्पष्ट वाचता आले नाही. कृपया पुन्हा स्कॅन करा.',
    },
  },
};

export function speakVerificationAlert(result, langCode = 'en') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !result) return false;
  const pack = STRINGS[langCode] || STRINGS.en;
  const langMeta = LANGUAGES.find((l) => l.code === langCode) || LANGUAGES[0];
  let key = result.alert_status;
  if (result.rescan_required) key = 'UNREADABLE';
  else if (result.status === 'EXPIRED') key = 'EXPIRED';
  else if (result.alert_status === 'MATCH') key = 'MATCH';
  else if (result.alert_status === 'NEAR MATCH') key = 'NEAR MATCH';
  else if (result.status === 'SUSPICIOUS PACKAGE') key = 'SUSPICIOUS PACKAGE';
  else if (result.status === 'MANUFACTURER RECORD VERIFIED') key = 'MANUFACTURER RECORD VERIFIED';
  else key = 'NOT LISTED';

  const text = pack.audio[key] || pack.audio['NOT LISTED'];
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = langMeta.speech;
  utter.rate = 0.96;
  window.speechSynthesis.speak(utter);
  return true;
}
