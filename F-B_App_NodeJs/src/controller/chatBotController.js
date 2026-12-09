const { SessionsClient } = require("@google-cloud/dialogflow");
import chatSessionStore from "../services/chatSessionStore";
require("dotenv").config();

const PROJECT_ID = "yesil-ibnv";
const LANGUAGE_CODE = "vi";
const SIZES = ["S", "M", "L"];
const MAX_DISH_LINES = 50;
const MAX_TABLES = 20;

// Tạo 1 lần dùng lại (trước đây tạo mới SessionsClient ở mỗi tin nhắn)
let sessionClient = null;
const getSessionClient = () => {
  if (!sessionClient) {
    sessionClient = new SessionsClient({
      credentials: {
        private_key: process.env.PRIVATE_KEY.replace(/\\n/g, "\n"),
        client_email: process.env.CLIENT_EMAIL,
      },
    });
  }
  return sessionClient;
};

// Tìm context theo TÊN. Trước đây lấy outputContexts[0], nhưng Dialogflow không đảm bảo
// thứ tự (Provide_date còn trả thêm pro_date, Provide_time trả thêm pro_time...).
const findContextFields = (queryResult, name) => {
  const ctx = (queryResult.outputContexts || []).find(
    (c) => c.name.split("/").pop() === name,
  );
  return ctx && ctx.parameters && ctx.parameters.fields
    ? ctx.parameters.fields
    : null;
};

function extractData(fields) {
  return {
    date: fields.date?.stringValue || null,
    time: fields.time?.stringValue || null,
    arrTable:
      fields.arrTable?.listValue?.values?.map(
        (v) => v.numberValue ?? v.stringValue,
      ) || [],
    numberPeople: fields.numberPeople?.numberValue || 0,
    actionOriginal: fields["action.original"]?.stringValue || "mua vé",
    fitdata: fields.fitdata?.boolValue || false,
    timeType: fields.timeType?.stringValue || null,
    // collecting | choose_table | choose_dishes | ready
    chatStep: fields.chatStep?.stringValue || null,
  };
}

// Chỉ nhận id bàn (số nguyên dương, không trùng). Webhook sẽ kiểm tra lại với DB.
function sanitizeTableIds(ids) {
  if (!Array.isArray(ids)) return [];
  const clean = ids.map((n) => parseInt(n, 10)).filter((n) => n > 0);
  return Array.from(new Set(clean)).slice(0, MAX_TABLES);
}

// Chỉ nhận menuId + size + quantity từ app. Giá luôn do backend tính lại từ DB.
function sanitizeItems(items) {
  if (!Array.isArray(items)) return [];
  return items
    .slice(0, MAX_DISH_LINES)
    .map((i) => ({
      menuId: parseInt(i && i.menuId, 10),
      size: i && SIZES.includes(i.size) ? i.size : null,
      quantity: parseInt(i && i.quantity, 10),
    }))
    .filter((i) => i.menuId > 0 && i.quantity > 0 && i.quantity <= 99);
}

let handleChatBot = async (req, res) => {
  const infoUser = req.user;
  const sessionId = `dfMessenger-${infoUser.id}`;
  const sessionClient = getSessionClient();
  const sessionPath = sessionClient.projectAgentSessionPath(
    PROJECT_ID,
    sessionId,
  );

  // Các loại tin nhắn từ app:
  //  - { textChat }                          : khách gõ chữ
  //  - { event: 'TABLES_SELECTED', tableIds } : khách chọn bàn bằng giao diện
  //  - { event: 'DISHES_SELECTED', items }    : khách chọn món bằng giao diện
  const { textChat, event, items, tableIds } = req.body;

  let queryInput;
  if (event === "TABLES_SELECTED") {
    chatSessionStore.tableSelections[chatSessionStore.sessionKey(sessionPath)] =
      sanitizeTableIds(tableIds);
    queryInput = {
      event: { name: "TABLES_SELECTED", languageCode: LANGUAGE_CODE },
    };
  } else if (event === "DISHES_SELECTED") {
    chatSessionStore.dishSelections[chatSessionStore.sessionKey(sessionPath)] =
      sanitizeItems(items);
    queryInput = {
      event: { name: "DISHES_SELECTED", languageCode: LANGUAGE_CODE },
    };
  } else if (typeof textChat === "string" && textChat.length > 0) {
    queryInput = { text: { text: textChat, languageCode: LANGUAGE_CODE } };
  } else {
    return res.status(400).send("Missing textChat");
  }

  try {
    const responses = await sessionClient.detectIntent({
      session: sessionPath,
      queryInput,
    });
    const result = responses[0].queryResult;

    const objectResult = {
      textOfYesil: result.fulfillmentText,
      step: null, // app dùng để hiện nút "Chọn bàn" / "Chọn món"
      numberPeople: 0, // app truyền cho màn chọn món
    };

    const ticketFields = findContextFields(result, "ticket_booking");
    if (ticketFields) {
      const parameters = extractData(ticketFields);
      objectResult.step = parameters.chatStep;
      objectResult.numberPeople = parameters.numberPeople;
      // App dùng 2 giá trị này để lấy danh sách bàn trống của đúng ngày + khung giờ
      objectResult.date = parameters.date;
      objectResult.timeType = parameters.timeType;
      // Đủ thông tin (kể cả món) thì trả `param` để app hiện thẻ Xác nhận / Hủy
      objectResult.param = parameters.fitdata
        ? {
            timeType: parameters.timeType,
            date: parameters.date,
            phoneCustomer: infoUser.phone,
            nameCustomer: infoUser.fullName,
            email: infoUser.email,
            numberPeople: parameters.numberPeople,
            arrIdTable: parameters.arrTable,
            fitdata: parameters.fitdata,
          }
        : null;
    }

    // Webhook đặt context 'booking_done' (lifespan 1) khi tạo vé thành công
    // để app biết mà xóa giỏ món.
    const doneFields = findContextFields(result, "booking_done");
    if (doneFields) {
      objectResult.ticketId = doneFields.ticketId?.numberValue || null;
    }

    res.json(objectResult);
  } catch (err) {
    console.error("ERROR:", err);
    res.status(500).send("Error processing your request");
  }
};

module.exports = {
  handleChatBot,
};
