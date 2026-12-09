"use strict";
// Đọc NGÀY / GIỜ / SỐ NGƯỜI trực tiếp từ câu khách gõ (tiếng Việt, có dấu hoặc không dấu),
// thay vì phụ thuộc vào @sys.date / @sys.time của Dialogflow (nhận diện tiếng Việt rất hạn chế).
//
// Hiểu được, ví dụ:
//   ngày : 28 | 28/11 | 28-11 | 28/11/2026 | ngày 28 | 28 tháng 11 | mai | tối nay | mốt | thứ sáu
//   giờ  : 12h | 12:00 | 12 giờ | 12h30 | 7h tối | 7 giờ rưỡi tối | bảy giờ sáng | lúc 12
//   người: 8 người | tám người | 2 người lớn 1 trẻ em (= 3)
//   gộp  : "8 người 12h", "28/11 lúc 12:00 cho 8 người", "mai 7h tối 6 người"

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const PEOPLE_UNIT =
  "(?:nguoi(?:\\s*lon)?|khach|vi|suat|ve(?:\\s*(?:lon|nho))?|tre\\s*em|tre\\s*con|nhoc|be)";
const WORD_NUM = {
  "muoi mot": 11,
  "muoi hai": 12,
  mot: 1,
  hai: 2,
  ba: 3,
  bon: 4,
  tu: 4,
  nam: 5,
  sau: 6,
  bay: 7,
  tam: 8,
  chin: 9,
  muoi: 10,
};
const WORD_ALT = Object.keys(WORD_NUM)
  .sort((a, b) => b.length - a.length)
  .join("|");
const WEEKDAY = {
  hai: 1,
  2: 1,
  ba: 2,
  3: 2,
  tu: 3,
  4: 3,
  nam: 4,
  5: 4,
  sau: 5,
  6: 5,
  bay: 6,
  7: 6,
};

const pad = (n) => String(n).padStart(2, "0");
const cut = (s, start, end) =>
  s.slice(0, start) + " ".repeat(end - start) + s.slice(end);

// bỏ dấu để khách gõ có dấu hay không dấu đều hiểu được (độ dài chuỗi giữ nguyên)
const normalize = (s) =>
  String(s || "")
    .normalize("NFC")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

/* ---------- ngày (theo giờ Việt Nam, UTC+7) ---------- */
const vnToday = (now) => {
  const d = new Date(now.getTime() + VN_OFFSET_MS);
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    dow: d.getUTCDay(),
  };
};
const addDays = (t, n) => {
  const d = new Date(Date.UTC(t.y, t.m - 1, t.d + n));
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
};
const isValidDate = (y, m, d) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return (
    t.getUTCFullYear() === y &&
    t.getUTCMonth() === m - 1 &&
    t.getUTCDate() === d
  );
};
const cmp = (a, b) => a.y - b.y || a.m - b.m || a.d - b.d;
// cùng dạng với @sys.date của Dialogflow: 12h trưa, múi giờ +07:00
const isoDate = (t) => `${t.y}-${pad(t.m)}-${pad(t.d)}T12:00:00+07:00`;

const dateFromParts = (d, mo, y, today) => {
  d = +d;
  mo = +mo;
  if (!(d >= 1 && d <= 31 && mo >= 1 && mo <= 12)) return null;
  let year;
  if (y) {
    year = +y < 100 ? 2000 + +y : +y;
    if (!isValidDate(year, mo, d)) return null;
  } else {
    year = today.y;
    if (!isValidDate(year, mo, d)) return null;
    if (cmp({ y: year, m: mo, d }, today) < 0) year += 1; // 5/1 nói vào tháng 11 = năm sau
    if (!isValidDate(year, mo, d)) return null;
  }
  return isoDate({ y: year, m: mo, d });
};

// chỉ nói "28": tháng này, nếu đã qua thì tháng sau
const dateFromDayOnly = (d, today) => {
  d = +d;
  if (!(d >= 1 && d <= 31)) return null;
  let y = today.y;
  let m = today.m;
  for (let i = 0; i < 13; i++) {
    if (isValidDate(y, m, d) && cmp({ y, m, d }, today) >= 0)
      return isoDate({ y, m, d });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return null;
};

/* ---------- giờ ---------- */
const readMinutes = (tail) => {
  let t = /^(\d{1,2})(?!\d)/.exec(tail); // 12h30
  if (t) return { minutes: +t[1], length: t[0].length };
  t = /^\s*ruoi\b/.exec(tail); // 7h rưỡi
  if (t) return { minutes: 30, length: t[0].length };
  // "12 giờ 30" (nhưng "12h 20 người" thì 20 là số người, không phải phút)
  t = new RegExp(`^\\s+(\\d{2})(?!\\d)(?!\\s*${PEOPLE_UNIT}\\b)`).exec(tail);
  if (t) return { minutes: +t[1], length: t[0].length };
  return { minutes: 0, length: 0 };
};

const findClock = (rest) => {
  let m = /\b(\d{1,2})\s*:\s*(\d{2})\b/.exec(rest); // 12:00
  if (m)
    return {
      hour: +m[1],
      minute: +m[2],
      start: m.index,
      end: m.index + m[0].length,
    };

  m = /\b(\d{1,2})\s*(?:h|g|gio)(?![a-z])/.exec(rest); // 12h, 12 giờ
  if (m) {
    const mm = readMinutes(rest.slice(m.index + m[0].length));
    return {
      hour: +m[1],
      minute: mm.minutes,
      start: m.index,
      end: m.index + m[0].length + mm.length,
    };
  }
  m = new RegExp(`\\b(${WORD_ALT})\\s*(?:gio|h)(?![a-z])`).exec(rest); // bảy giờ
  if (m) {
    const mm = readMinutes(rest.slice(m.index + m[0].length));
    return {
      hour: WORD_NUM[m[1]],
      minute: mm.minutes,
      start: m.index,
      end: m.index + m[0].length + mm.length,
    };
  }
  m = /\bluc\s*(\d{1,2})(?![\d:\/h])\b/.exec(rest); // lúc 12
  if (m)
    return {
      hour: +m[1],
      minute: 0,
      start: m.index,
      end: m.index + m[0].length,
    };
  return null;
};

// "tối" (buổi tối) và "tôi" (I) cùng không dấu là "toi": ưu tiên tìm bản có dấu
const detectPeriod = (lower, norm) => {
  const acc = /(sáng|trưa|chiều|tối|đêm)/.exec(lower);
  if (acc)
    return {
      sáng: "sang",
      trưa: "trua",
      chiều: "chieu",
      tối: "toi",
      đêm: "toi",
    }[acc[1]];
  const un = /\b(sang|trua|chieu|dem)\b/.exec(norm);
  if (un) return un[1] === "dem" ? "toi" : un[1];
  if (/\d\s*(?:h|g|gio)\s*toi\b|\btoi\s+(?:nay|mai|mot|kia)\b/.test(norm))
    return "toi";
  return null;
};

const applyPeriod = (hour, period) => {
  if (hour >= 12) return hour;
  if (period === "chieu" || period === "toi") return hour + 12;
  if (period === "trua" && hour >= 1 && hour <= 4) return hour + 12; // 1h trưa = 13h
  if (!period && hour >= 1 && hour <= 5) return hour + 12; // quán không mở 1-5h sáng
  return hour;
};

/* ============================== parser chính ============================== */

// have: { date, time, people } = thông tin đã có từ các lượt trước (để hiểu câu chỉ có 1 con số)
function parseBookingText(rawText, { now = new Date(), have = {} } = {}) {
  const out = {
    found: false,
    values: {},
    ambiguous: false,
    question: "",
    update: false,
    bare: false,
  };
  const lower = String(rawText || "")
    .normalize("NFC")
    .toLowerCase();
  let rest = normalize(rawText);
  if (!rest.trim()) return out;

  const today = vnToday(now);
  const period = detectPeriod(lower, rest);
  out.update = /\b(them|bot|bo|huy|giam|loai|xoa|tang)\b/.test(rest); // "thêm/bớt N người"

  /* ----- ngày ----- */
  const tryDate = (re, build) => {
    const m = re.exec(rest);
    if (!m) return false;
    const iso = build(m);
    if (!iso) return false;
    out.values.date = iso;
    rest = cut(rest, m.index, m.index + m[0].length);
    return true;
  };
  const day = (t) => isoDate(t);

  tryDate(
    /(?:\bngay\s*)?\b(\d{1,2})\s*([\/\-.])\s*(\d{1,2})(?:\s*\2\s*(\d{2,4}))?(?!\d)/,
    (m) => dateFromParts(m[1], m[3], m[4], today),
  ) ||
    tryDate(
      /(?:\bngay\s*)?\b(\d{1,2})\s*thang\s*(\d{1,2})(?:\s*nam\s*(\d{2,4}))?\b/,
      (m) => dateFromParts(m[1], m[2], m[3], today),
    ) ||
    tryDate(/\b(?:ngay|mung|mong)\s*(\d{1,2})(?![\d\/\-:h])\b/, (m) =>
      dateFromDayOnly(m[1], today),
    ) ||
    tryDate(/\b(ngay kia|ngay mot|(?:sang|trua|chieu|toi) (?:mot|kia))\b/, () =>
      day(addDays(today, 2)),
    ) ||
    (() => {
      // "mốt" có dấu (không dấu "mot" là số 1 nên không đoán)
      const m = /(^|[\s,.;!?])mốt(?=$|[\s,.;!?])/.exec(lower);
      if (!m) return false;
      const start = m.index + m[1].length;
      out.values.date = day(addDays(today, 2));
      rest = cut(rest, start, start + 3);
      return true;
    })() ||
    tryDate(/\b(ngay mai|bua mai|mai)\b/, () => day(addDays(today, 1))) ||
    tryDate(/\b(hom nay|bua nay|nay)\b/, () => day(today)) ||
    tryDate(
      /\b(?:thu\s*(hai|ba|tu|nam|sau|bay|[2-7])|(chu\s*nhat|cn))\b/,
      (m) =>
        day(addDays(today, ((m[2] ? 0 : WEEKDAY[m[1]]) - today.dow + 7) % 7)),
    );

  /* ----- giờ ----- */
  const clock = findClock(rest);
  if (
    clock &&
    clock.hour >= 0 &&
    clock.hour <= 23 &&
    clock.minute >= 0 &&
    clock.minute <= 59
  ) {
    const hour = applyPeriod(clock.hour, period);
    out.values.time = `${today.y}-${pad(today.m)}-${pad(today.d)}T${pad(hour)}:${pad(clock.minute)}:00+07:00`;
    rest = cut(rest, clock.start, clock.end);
  }

  /* ----- số người (không đọc khi khách nói "thêm/bớt N người") ----- */
  if (!out.update) {
    let total = 0;
    let any = false;
    const reNum = new RegExp(`\\b(\\d{1,3})\\s*${PEOPLE_UNIT}\\b`, "g");
    const reWord = new RegExp(
      `\\b(${WORD_ALT})\\s*(?:nguoi|khach|vi|suat)\\b`,
      "g",
    );
    rest = rest.replace(reNum, (all, n) => {
      total += +n;
      any = true;
      return " ".repeat(all.length);
    });
    rest = rest.replace(reWord, (all, w) => {
      total += WORD_NUM[w];
      any = true;
      return " ".repeat(all.length);
    });
    if (any && total >= 1 && total <= 99) out.values.numberPeople = total;
  }

  out.found = Object.keys(out.values).length > 0;

  /* ----- câu chỉ có 1 con số ("28", "12", "8"): dựa vào thông tin còn thiếu ----- */
  if (!out.found) {
    const leftover = rest
      .replace(
        /\b(ngay|la|nha|nhe|a|ak|ok|oke|vang|da|di|thi|vay|nua|luc|vao|cho|giup|minh|toi|em|thoi|voi)\b/g,
        " ",
      )
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    const m = /^(\d{1,3})$/.exec(leftover);
    const n = m ? +m[1] : null;
    const missing = ["date", "time", "people"].filter((k) => !have[k]);
    if (n !== null && missing.length > 0) {
      const target =
        missing.length === 1
          ? missing[0]
          : missing[0] === "date" && n >= 1 && n <= 31
            ? "date"
            : null;
      if (target === "date") {
        const iso = dateFromDayOnly(n, today);
        if (iso) out.values.date = iso;
      } else if (target === "time" && n >= 0 && n <= 23) {
        out.values.time = `${today.y}-${pad(today.m)}-${pad(today.d)}T${pad(applyPeriod(n, period))}:00:00+07:00`;
      } else if (target === "people" && n >= 1 && n <= 99) {
        out.values.numberPeople = n;
      } else if (target === null) {
        out.ambiguous = true;
        out.question = `Tớ chưa rõ số ${n} là ngày, giờ hay số người. Cậu nói rõ giúp tớ nhé, ví dụ "ngày ${n}", "${n}h" hoặc "${n} người".`;
      }
      out.found = Object.keys(out.values).length > 0;
      out.bare = out.found;
    }
  }
  return out;
}

/* ============================== gắn vào webhook ============================== */

function createBookingTextHandler({
  userSessions,
  setDataBooking,
  getDataBooking,
  checkExitParam,
}) {
  const hasTableCue = (text) => /\b(ban|b)\s*\d/.test(normalize(text));

  // Đọc ngày/giờ/số người từ câu khách gõ và ghi đè vào context ticket_booking.
  function applyTextParsing(agent) {
    const none = {
      found: false,
      values: {},
      ambiguous: false,
      question: "",
      update: false,
      bare: false,
    };
    const ticketContext = agent.context.get("ticket_booking");
    if (!ticketContext) return none;

    const prev = userSessions[agent.session] || {};
    const have = {
      date: !!(prev.date || prev.date_custom),
      time: !!prev.time,
      people: Number(prev.numberPeople) > 0,
    };
    const parsed = parseBookingText(agent.query, { now: new Date(), have });
    if (!parsed.found) return parsed;

    const patch = { ...parsed.values };
    if (parsed.values.date) patch.date_custom = ""; // tránh bị convertDate(date_custom) ghi đè ngày vừa đọc
    // Dialogflow hay bốc nhầm số trong "28/11", "12h", "8 người" thành số bàn / số người
    if (!hasTableCue(agent.query)) patch.arrTable = prev.arrTable || [];
    if (!parsed.update && parsed.values.numberPeople === undefined)
      patch.numberPeople = prev.numberPeople || "";

    agent.context.set({
      name: "ticket_booking",
      lifespan: 5,
      parameters: { ...ticketContext.parameters, ...patch },
    });
    return parsed;
  }

  // true = câu này có ngày/giờ/số người và đã trả lời xong; false = để handler gốc xử lý tiếp
  async function handleBookingText(agent) {
    const parsed = applyTextParsing(agent);
    if (parsed.ambiguous) {
      agent.add(parsed.question);
      return true;
    }
    if (!parsed.found) return false;
    // vừa "thêm/bớt người" vừa có ngày/giờ: giá trị đã ghi vào context, handler gốc lo phần cộng/trừ người
    if (parsed.update) return false;

    await setDataBooking(agent);
    const { result } = await checkExitParam(agent, getDataBooking(agent));
    agent.add(result);
    return true;
  }

  return { applyTextParsing, handleBookingText };
}

module.exports = { parseBookingText, createBookingTextHandler, normalize };
