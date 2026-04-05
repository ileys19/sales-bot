const express = require("express");
const axios = require("axios");
const app = express();
app.use(express.json());
// ===== إعداداتك =====
const PAGE_ACCESS_TOKEN = "EAAN7HzPdiMsBRI1C173Y17YbfdIpZCvFzcCFhJ5qhEfQ4GLB8RqHbDX2lZCAVz0bhG89diwMyiSGjl0mY9qsgiuwNX0zOK0FJyDreo8Lhy2zTbbmLs7ZCvS36b61Y8myulQZAn8RXdi0foOZAfGW5dHB8wQNXvSxjcrQUy9jyYBLXX1HP3zx7ZA6RM4HqrbWPzkEfHrpaKpMAfl0YxUmEPNMSJzmWkYMQfzOi117NqcwtHfjRM5CBX";
const VERIFY_TOKEN = "59ce298b6325db48f4506fdab0874e44";

// ===== ذاكرة البوت =====
const sessions = {};
// ===== التحقق من الـ Webhook =====
app.get("/webhook", (req, res) => {
  if (req.query["hub.verify_token"] === VERIFY_TOKEN) {
    res.send(req.query["hub.challenge"]);
  } else {
    res.sendStatus(403);
  }
});

// ===== استقبال الرسائل =====
app.post("/webhook", (req, res) => {
  const body = req.body;
  if (body.object === "page") {
    body.entry.forEach((entry) => {
      entry.messaging.forEach((event) => {
        if (event.message && !event.message.is_echo) {
          handleMessage(event.sender.id, event.message.text);
        }
      });
    });
    res.sendStatus(200);
  } else {
    res.sendStatus(404);
  }
});
// ===== قائمة الولايات =====
const WILAYAS = [
  "أدرار","الشلف","الأغواط","أم البواقي","باتنة","بجاية","بسكرة","بشار",
  "البليدة","البويرة","تمنراست","تبسة","تلمسان","تيارت","تيزي وزو","الجزائر",
  "الجلفة","جيجل","سطيف","سعيدة","سكيكدة","سيدي بلعباس","عنابة","قالمة",
  "قسنطينة","المدية","مستغانم","المسيلة","معسكر","ورقلة","وهران","البيض",
  "إليزي","برج بوعريريج","بومرداس","الطارف","تندوف","تيسمسيلت","الوادي",
  "خنشلة","سوق أهراس","تيبازة","ميلة","عين الدفلى","النعامة","عين تيموشنت",
  "غرداية","غليزان","تيميمون","برج باجي مختار","أولاد جلال","بني عباس",
  "عين صالح","إن قزام","تقرت","جانت","المغير","المنيعة"
];
// ===== دالة تجلب أو تنشئ جلسة الزبون =====
function getSession(id) {
  if (!sessions[id]) sessions[id] = { step: 0, order: {} };
  return sessions[id];
}
async function handleMessage(senderId, text) {
  if (!text) return;
  const session = getSession(senderId);
  const msg = text.trim();

  if (session.step === 0) {
    await send(senderId,
      `مرحباً بك! 👋\n\n` +
      `أنا بوت Abati Store، كيف يمكنني مساعدتك؟\n\n` +
      `اكتب اسم المنتج الذي تبحث عنه وسأعطيك كل المعلومات 😊`
    );
    session.step = 1;

  } else if (session.step === 1) {
    session.order.product = msg;
    await send(senderId,
      `تريد معرفة المزيد عن: *${msg}* 👍\n\n` +
      `هل تريد الطلب؟ اكتب *نعم* للمتابعة`
    );
    session.step = 2;

  } else if (session.step === 2) {
    const yes = ["نعم","أيوه","yes","ok","طلب"].some(w => msg.toLowerCase().includes(w));
    if (yes) {
      await send(senderId, "ممتاز! 🎉\nأرسل لي *اسمك الكامل* من فضلك:");
      session.step = 3;
    } else {
      await send(senderId, "لا بأس! إذا احتجت شيئاً اكتب لي في أي وقت 😊");
      session.step = 0;
    }

  } else if (session.step === 3) {
    if (msg.length < 3) {
      await send(senderId, "الرجاء إدخال اسمك الكامل.");
      return;
    }
    session.order.name = msg;
    await send(senderId, `شكراً ${msg.split(" ")[0]}! 😊\nأرسل لي *رقم هاتفك*:`);
    session.step = 4;

  } else if (session.step === 4) {
    const phone = msg.replace(/\s/g, "");
    if (!/^(0[5-7]\d{8}|\+213[5-7]\d{8})$/.test(phone)) {
      await send(senderId, "رقم الهاتف غير صحيح ❌\nمثال: 0551234567");
      return;
    }
    session.order.phone = phone;
    await send(senderId, "اختر *الولاية* التي تريد الشحن إليها:\nمثال: الجزائر، وهران، سطيف...");
    session.step = 5;

  } else if (session.step === 5) {
    const found = WILAYAS.find(w => msg.includes(w) || w.includes(msg));
    if (!found) {
      await send(senderId, "لم أجد الولاية ❌\nتأكد من الكتابة مثل: الجزائر أو وهران");
      return;
    }
    session.order.wilaya = found;
    await send(senderId, `الولاية: ${found} ✅\nاكتب *اسم البلدية*:`);
    session.step = 6;

  } else if (session.step === 6) {
    session.order.commune = msg;
    const o = session.order;
    await send(senderId,
      `✅ تم تسجيل طلبك!\n\n` +
      `📦 المنتج: ${o.product}\n` +
      `👤 الاسم: ${o.name}\n` +
      `📱 الهاتف: ${o.phone}\n` +
      `📍 الولاية: ${o.wilaya}\n` +
      `🏘️ البلدية: ${o.commune}\n\n` +
      `سنتواصل معك قريباً 🚀`
    );
    session.step = 0;
  }
}
// ===== دالة إرسال الرسائل =====
async function send(recipientId, text) {
  await axios.post(
    `https://graph.facebook.com/v18.0/me/messages?access_token=${PAGE_ACCESS_TOKEN}`,
    { recipient: { id: recipientId }, message: { text } }
  );
}

// ===== تشغيل السيرفر =====
app.listen(3000, () => {
  console.log("البوت يعمل على المنفذ 3000 ✅");
});