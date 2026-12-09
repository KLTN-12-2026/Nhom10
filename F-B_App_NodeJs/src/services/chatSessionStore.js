// Bộ nhớ dùng chung giữa 2 nơi cùng chạy trong backend:
//  - chatBotController      (app -> backend -> Dialogflow)
//  - webhookChatBotController (Dialogflow -> backend)
//
// Món khách chọn trong app được lưu ở đây (không đưa vào context của Dialogflow
// vì danh sách món dài và cần kiểm tra lại với DB trước khi dùng).
//
// Lưu ý: đây là bộ nhớ trong 1 process, giống `userSessions` cũ.
// Nếu sau này chạy nhiều instance / cluster thì chuyển sang Redis.

// key: agent.session (đường dẫn đầy đủ của session Dialogflow)
const userSessions = {};

// key: sessionKey(session) -> [{ menuId, size, quantity }]
const dishSelections = {};

// key: sessionKey(session) -> [tableId, ...]  (bàn khách chọn trên giao diện)
const tableSelections = {};

// "projects/yesil-ibnv/agent/sessions/dfMessenger-12" -> "dfMessenger-12"
// (cả hai nơi đều tính ra cùng một key từ cùng một session)
const sessionKey = (session) =>
  String(session || "")
    .split("/")
    .pop();

module.exports = { userSessions, dishSelections, tableSelections, sessionKey };
