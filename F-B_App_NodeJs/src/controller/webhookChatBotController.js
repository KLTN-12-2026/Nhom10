const { WebhookClient } = require("dialogflow-fulfillment");
// import { result } from 'lodash';
import scheduleServices from "../services/scheduleServices";
import tableServices from "../services/tableServices";
import ticketServices from "../services/ticketServices";
import userServices from "../services/userServices";
import menuService from "../services/menuServices";
import chatSessionStore from "../services/chatSessionStore";
import { createBookingTextHandler } from "../services/bookingText";
// userSessions: trạng thái đặt vé theo session (dùng chung với chatBotController)
// dishSelections: món khách chọn trong app, key = sessionKey(session)
const { userSessions, dishSelections, tableSelections, sessionKey } =
  chatSessionStore;

// Đọc ngày / giờ / số người trực tiếp từ câu khách gõ ("28", "28/11", "12h", "8 người 12h"...)
// (dùng hàm bọc để gọi lúc chạy, không bị lỗi thứ tự khai báo)
const { applyTextParsing, handleBookingText } = createBookingTextHandler({
  userSessions,
  setDataBooking: (agent) => setDataBooking(agent),
  getDataBooking: (agent) => getDataBooking(agent),
  checkExitParam: (agent, data) => check_Exit_Param(agent, data),
});

// true  = khách phải chọn ít nhất 1 món mới xác nhận được (giống REQUIRE_DISHES ở app)
// false = cho phép đặt bàn không kèm món (khách vẫn chọn được bằng "chọn món")
const REQUIRE_DISHES = true;

const formatMoney = (amount) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    amount,
  );

// Số chỗ của bàn (fallback 2 nếu service không trả maxPeople)
const seatsOfTable = (table) => table.maxPeople || 2;

const getMinPrice = (menu) => {
  if (!menu.many_sizes) return menu.price_L || null;
  const values = [menu.price_S, menu.price_M, menu.price_L].filter((v) => !!v);
  return values.length ? Math.min(...values) : null;
};

async function contextMiddleware(agent, requiredContext, text) {
  const activeContext = agent.context.get(requiredContext);

  if (activeContext) {
    const { result, full, fitdata } = await check_Exit_Param(
      agent,
      activeContext.parameters,
    );
    return `cậu vẫn chưa hoàn thành ${text}. ${result}. 
        \nCậu có muốn hủy quá trình đặt vé hay không!`;
  }
  return "";
}

async function handleWelcome(agent) {
  const sessionId = agent.session;
  if (!userSessions[sessionId]) {
    userSessions[sessionId] = {};
  }

  const idUser = agent.session.split("/")[4].split("-")[1];
  const infoUser = await userServices.getAllUsers(idUser);
  userSessions[sessionId] = {
    ...userSessions[sessionId],
    ...{
      nameCustomer: infoUser?.dataUser?.fullName || "DangBot",
      email: infoUser?.dataUser?.email || "bot@gmail.com",
      phoneCustomer: infoUser?.dataUser?.phone || "09050949389",
    },
  };

  const text = await contextMiddleware(agent, "ticket_booking", "việc đặt vé");
  if (text) {
    agent.add(text);
    return;
  }
  const responses = [
    "Chào cậu. Hôm nay cậu muốn tớ giúp gì nào?",
    "Chào cậu. Tớ có thể giúp gì cho cậu?",
  ];

  const randomIndex = Math.floor(Math.random() * responses.length);
  agent.add(responses[randomIndex]);
}

async function handleFallback(agent) {
  if (await handleBookingText(agent)) return;
  const text = await contextMiddleware(agent, "ticket_booking", "việc đặt vé");
  if (text) {
    agent.add("Tớ chưa hiểu nhưng " + text);
    return;
  }
  const responses = [
    "Tớ chưa hiểu. Cậu có thể nói lại không?",
    "Xin lỗi, cậu có thể nói lại không?",
    "Xin lỗi, cậu có thể nhắc lại được không?",
    "Xin lỗi, tớ vẫn chưa hiểu.",
    "Tớ không chắc mình hiểu. Cậu có thể giải thích lại không?",
  ];

  const randomIndex = Math.floor(Math.random() * responses.length);
  agent.add(responses[randomIndex]);
}

async function handleOpening_Hours(agent) {
  const text = await contextMiddleware(agent, "ticket_booking", "việc đặt vé");
  const responses = [
    "Nhà hàng chúng tớ mở cửa từ 11am đến 10pm từ thứ 2 đến chủ nhật hàng tuần",
    "Nhà hàng chúng tớ mở cửa từ 11 giờ đến 22 giờ tất cả các ngày trong tuần",
  ];

  const randomIndex = Math.floor(Math.random() * responses.length);
  agent.add(`${responses[randomIndex]}
        \n${text}`);
}

async function handle_Concept_Buffet(agent) {
  const text = await contextMiddleware(agent, "ticket_booking", "việc đặt vé");
  const responses = [
    "Hiện nhà hàng chúng tớ phục vụ theo thực đơn gọi món. Cậu đặt bàn trước, chọn món ngay trong lúc đặt, và giá được tính theo từng món chứ không tính theo đầu người nhé.",
    "Nhà hàng chúng tớ không bán vé buffet nữa mà phục vụ gọi món theo thực đơn. Cậu có thể đặt bàn trước và chọn món, giá theo giá từng món ăn.",
  ];

  const randomIndex = Math.floor(Math.random() * responses.length);
  agent.add(`${responses[randomIndex]}
        \n${text} `);
}

async function handle_Concept_Chicken(agent) {
  const text = await contextMiddleware(agent, "ticket_booking", "việc đặt vé");
  const responses =
    "Nhà hàng chúng tớ có các món gà như gà rán giòn, gà sốt mật ong và gà nướng BBQ. Được chế biến thơm ngon, đậm vị và luôn nóng hổi.";

  agent.add(`${responses}
        \n${text} `);
}

async function handle_Special_Occasions(agent) {
  const text = await contextMiddleware(agent, "ticket_booking", "việc đặt vé");
  const responses =
    "Nhà hàng chúng tớ nhận tổ chức các buổi tiệc sinh nhật, họp mặt và sự kiện lớn với nhiều ưu đãi hấp dẫn. Cậu có thể đặt tiệc sinh nhật hoặc sự kiện qua hotline: 0896411128  hoặc đến trực tiếp nhà hàng để thảo luận chi tiết.";

  agent.add(`${responses}
        \n${text} `);
}

async function handle_list_food(agent) {
  const text = await contextMiddleware(agent, "ticket_booking", "việc đặt vé");
  const arrMenu = await menuService.getAllMenu("ALL");
  const MAX_PER_CATEGORY = 6;

  // Gom theo danh mục lấy từ DB (không còn hard-code M1, M3, M6...)
  const byCategory = new Map();
  arrMenu.forEach((element) => {
    const name =
      (element.categoryData && element.categoryData.valueVi) ||
      element.category;
    if (!byCategory.has(name)) byCategory.set(name, []);
    byCategory.get(name).push(element);
  });

  let lines = "";
  byCategory.forEach((dishes, name) => {
    const shown = dishes.slice(0, MAX_PER_CATEGORY).map((d) => {
      const min = getMinPrice(d);
      return min
        ? `${d.name} (${d.many_sizes ? "từ " : ""}${formatMoney(min)})`
        : d.name;
    });
    lines += `\n\n ${name}: ${shown.join(", ")}${dishes.length > MAX_PER_CATEGORY ? " và nhiều món khác" : ""}`;
  });

  if (arrMenu.length > 0) {
    agent.add(`Thực đơn của chúng tớ có:${lines}
        \n\nCậu có thể đặt bàn trước và chọn món luôn nhé!
        \n${text} `);
  } else {
    agent.add(`Thực đơn đang được cập nhật, cậu quay lại sau nhé!
        \n${text} `);
  }
}

async function hanlde_Location(agent) {
  const text = await contextMiddleware(agent, "ticket_booking", "việc đặt vé");
  const responses = [
    "Địa chỉ của chúng tớ: 114 Ngô Quyền, Đà Nẵng, Việt Nam. Hân hạnh đón tiếp cậu.",
    "Nhà hàng tọa lạc tại trung tâm thành phố, địa chỉ cụ thể là 114 Ngô Quyền, Đà Nẵng, Việt Nam. Hân hạnh đón tiếp cậu",
  ];

  const randomIndex = Math.floor(Math.random() * responses.length);
  agent.add(`${responses[randomIndex]}
        \n${text} `);
}

async function hanldeActive_day(agent) {
  const text = await contextMiddleware(agent, "ticket_booking", "việc đặt vé");
  let day_active = await scheduleServices.getDayActive();
  let day_Active_string = "";
  day_active.forEach((element) => {
    day_Active_string += `\n\n${formatDate(element.date)} - có ${element.count} khung giờ`;
  });
  if (day_active.length > 0) {
    agent.add(`Nhà hàng chúng tớ hiện đang nhận đặt bàn ${day_active.length > 1 ? "các ngày sau" : "ngày"}: ${day_Active_string}
            \n${text}`);
  } else {
    agent.add(
      "Nhà hàng chúng tớ hiện chưa mở lịch đặt bàn nào, mong cậu thông cảm và quay lại sau!",
    );
  }
}

async function hanldeThanks(agent) {
  const text = await contextMiddleware(agent, "ticket_booking", "việc đặt vé");
  agent.add(`Không có gì, được giúp cậu là niềm vinh hạnh của tớ! 
        \n${text}`);
}

let convertDate = (value) => {
  let result = null;
  const today = new Date();
  switch (value) {
    case "today":
      result = today;
      break;
    case "tomorrow":
      result = new Date(today);
      result.setDate(today.getDate() + 1);
      break;
    case "day_after_tomorrow":
      result = new Date(today);
      result.setDate(today.getDate() + 2);
      break;

    default:
      break;
  }

  return result ? result.toISOString() : null;
};

let setTimeTypeContext = async (agent, timeType) => {
  userSessions[agent.session] = {
    ...userSessions[agent.session],
    timeType: timeType,
  };
  const ticketContext = agent.context.get("ticket_booking");
  agent.context.set({
    name: "ticket_booking",
    lifespan: 5,
    parameters: {
      ...ticketContext.parameters,
      timeType: timeType,
    },
  });
};

let check_Exit_Param = async (agent, dataBooking) => {
  let result = "Tớ cần cậu cung cấp thêm thông tin về: ";
  let full = true;
  let fitdata = false;
  // collecting | choose_table | choose_dishes | ready  (chatBotController trả về cho app)
  let step = "collecting";
  let tablePatch = {};
  dataBooking = dataBooking || {};

  const missing = [];
  if (!dataBooking.date && !dataBooking.date_custom)
    missing.push("thời gian (ngày)");
  if (!dataBooking.time) missing.push("khung giờ");
  if (!(Number(dataBooking.numberPeople) > 0)) missing.push("số lượng người");
  if (missing.length > 0) {
    result += missing.join(", ");
    full = false;
  }

  if (full) {
    const {
      resultFit,
      fit,
      step: fitStep,
      clearTables,
    } = await check_Fit_Param(agent, dataBooking);
    result = resultFit;
    fitdata = fit;
    step = fitStep;
    // Bàn đã chọn không còn hợp lệ (có người đặt trước / thiếu chỗ / thừa chỗ): xóa để khách chọn lại
    if (clearTables) {
      tablePatch = { arrTableIds: [], arrTable: [] };
      userSessions[agent.session] = {
        ...userSessions[agent.session],
        ...tablePatch,
      };
    }
  }
  const ticketContext = agent.context.get("ticket_booking");
  userSessions[agent.session] = {
    ...userSessions[agent.session],
    fitdata: fitdata,
  };
  agent.context.set({
    name: "ticket_booking",
    lifespan: 5,
    parameters: {
      ...(ticketContext ? ticketContext.parameters : {}),
      ...tablePatch,
      fitdata: fitdata,
      chatStep: step,
    },
  });
  return { result, full, fitdata, step };
};

let check_Fit_Param = async (agent, dataBooking) => {
  // kiểm tra khung giờ, bàn trống, số chỗ và món đã chọn
  let resultFit = "";
  let fit = false;
  let step = "collecting";
  let clearTables = false;
  const numberPeople = Number(dataBooking.numberPeople) || 0;

  const date = new Date(dataBooking.date);
  const time = new Date(dataBooking.time);
  if (
    new Date(dataBooking.date).setHours(0, 0, 0, 0) >=
    new Date().setHours(0, 0, 0, 0)
  ) {
    let dataSchedule = await scheduleServices.getSchedule2({
      date: date.getTime(),
    });
    if (dataSchedule.length > 0) {
      let list_timeTypeString = "";
      let timeType;
      let chooseTimeType = false;
      dataSchedule.forEach((element) => {
        list_timeTypeString += `\n\n ${element.allCodeData.valueVi}`;
      });

      for (const element of dataSchedule) {
        if (
          formatTime(dataBooking.time) ===
          element.allCodeData.valueVi.substring(0, 5)
        ) {
          await setTimeTypeContext(agent, element.timeType);
          chooseTimeType = true;
          timeType = element;
        }
      }

      if (chooseTimeType) {
        step = "choose_table";
        let tableEmpty = await tableServices.getTableEmptyBySchedule({
          date: date.getTime(),
          timeType: timeType.timeType,
        });
        const emptyTables = tableEmpty.filter((t) => t.isEmpty);
        const byId = new Map(emptyTables.map((t) => [Number(t.id), t]));
        // Khách gõ "bàn 5" = số bàn (tableNumber); chọn trên giao diện thì app gửi id bàn
        const byNumber = new Map(
          emptyTables.map((t) => [Number(t.tableNumber), t]),
        );
        const pickedIds = (dataBooking.arrTableIds || [])
          .map(Number)
          .filter((n) => n > 0);
        const typedNumbers = dataBooking.arrTable || [];

        if (pickedIds.length > 0 || typedNumbers.length > 0) {
          const chosen = [];
          let failedCount = 0;
          if (pickedIds.length > 0) {
            pickedIds.forEach((id) => {
              const table = byId.get(id);
              if (table) chosen.push(table);
              else failedCount += 1;
            });
          } else {
            typedNumbers.forEach((n) => {
              const table = byNumber.get(Number(n));
              if (table) chosen.push(table);
              else failedCount += 1;
            });
          }

          if (failedCount > 0) {
            // chỉ xóa khi bàn đã bị người khác đặt; thiếu/thừa chỗ thì giữ lại để khôi phục khi số người đổi lại
            clearTables = true;
            resultFit = `Có bàn cậu chọn vừa được người khác đặt hoặc không còn hoạt động. Cậu nhấn nút "Chọn bàn" bên dưới để chọn lại giúp tớ nhé.`;
          } else {
            const seats = chosen.reduce((sum, t) => sum + seatsOfTable(t), 0);
            const minSeat = Math.min(...chosen.map(seatsOfTable));
            if (seats < numberPeople) {
              resultFit = `Số chỗ ngồi cậu chọn (${seats}) vẫn chưa đủ cho ${numberPeople} người. Cậu nhấn nút "Chọn bàn" bên dưới để chọn thêm bàn nhé.`;
            } else if (seats - minSeat >= numberPeople) {
              resultFit = `Số chỗ ngồi cậu chọn (${seats}) nhiều hơn mức cần cho ${numberPeople} người. Cậu nhấn nút "Chọn bàn" bên dưới để chọn lại nhé.`;
            } else {
              // Bàn đã ổn: lưu id bàn thật để dùng lúc xác nhận
              userSessions[agent.session] = {
                ...userSessions[agent.session],
                arrIdTable: chosen.map((t) => t.id),
              };

              const items = dishSelections[sessionKey(agent.session)] || [];
              let order = { rows: [], total: 0 };
              if (items.length > 0) {
                // Giá luôn tính lại từ DB, không tin dữ liệu từ app
                order = await ticketServices.buildOrderItems(items, "ONLINE");
              }

              const baseInfo = `
                            \n - Thời gian: ${formatDate(dataBooking.date)}
                            \n - Khung giờ: ${timeType.allCodeData.valueVi}
                            \n - Số người: ${numberPeople}
                            \n - Bàn đã chọn: ${chosen.map((t) => `B${t.tableNumber}`).join(", ")}`;

              if (order.error) {
                delete dishSelections[sessionKey(agent.session)];
                step = "choose_dishes";
                resultFit = `Có món không còn bán hoặc không hợp lệ nên tớ đã xóa danh sách món cũ. Cậu nhấn nút "Chọn món" bên dưới để chọn lại giúp tớ nhé.${baseInfo}`;
              } else if (items.length === 0 && REQUIRE_DISHES) {
                step = "choose_dishes";
                resultFit = `Bàn đã ổn rồi! Giờ cậu nhấn nút "Chọn món" bên dưới để chọn món cho bữa ăn nhé.${baseInfo}`;
              } else {
                const dishText =
                  order.rows.length > 0
                    ? order.rows
                        .map(
                          (r) =>
                            `${r.quantity} x ${r.dishName}${r.size ? ` (${r.size})` : ""} - ${formatMoney(r.unitPrice * r.quantity)}`,
                        )
                        .join("\n")
                    : "Chưa chọn món (cậu có thể gọi món tại nhà hàng)";
                resultFit = `Cậu hãy kiểm tra lại thông tin và nhấn vào nút "Xác nhận" bên dưới để tiến hành ${dataBooking["action.original"] || "đặt bàn"} nhé${baseInfo}
                                \n - Món đã chọn:\n${dishText}
                                \n - Tạm tính: ${formatMoney(order.total)}`;
                fit = true;
                step = "ready";
              }
            }
          }
        } else if (emptyTables.length === 0) {
          step = "collecting";
          resultFit = `Khung giờ này nhà hàng đã hết bàn trống, cậu chọn khung giờ khác giúp tớ nhé: ${list_timeTypeString}`;
        } else {
          // Chưa chọn bàn: app hiện nút "Chọn bàn" (sơ đồ bàn) ở bước choose_table
          resultFit = `Khung giờ này còn ${emptyTables.length} bàn trống. Cậu nhấn nút "Chọn bàn" bên dưới để chọn bàn cho ${numberPeople} người nhé.`;
        }
      } else {
        step = "collecting";
        resultFit = `Hiện tại ngày ${formatDate(date)} nhà hàng chúng tớ chỉ có các khung giờ sau: ${list_timeTypeString}
                \nHãy chọn đúng với khung giờ phù hợp với bên trên`;
      }
    } else {
      resultFit = `Hiện tại ngày ${formatDate(date)} nhà hàng chúng tớ vẫn chưa mở/hết khung giờ đặt bàn, mong cậu thông cảm, cậu có muốn đổi sang ngày khác không?`;
    }
  } else {
    resultFit = `Thời gian cậu chọn đã qua ngày hôm nay. Hãy chọn lại thời gian khác`;
  }

  return { resultFit, fit, step, clearTables };
};

function getDataBooking(agent) {
  const context = agent.context.get("ticket_booking");
  return context && context.parameters ? context.parameters : {};
}

async function setDataBooking(agent) {
  const filteredParams = Object.fromEntries(
    Object.entries(getDataBooking(agent)).filter(
      ([key, value]) => value !== null && value !== undefined && value !== "",
    ),
  );
  const sessionId = agent.session;
  userSessions[sessionId] = {
    ...userSessions[sessionId],
    ...filteredParams,
  };
  agent.context.set({
    name: "ticket_booking",
    lifespan: 5,
    parameters: userSessions[sessionId],
  });
}

async function handleUpdatePeople(agent, count, typeUpdate) {
  const sessionId = agent.session;
  // Số người hiện tại lấy từ userSessions (context đã bị ghi đè bằng con số "+2/-2" vừa nói)
  let newCount = Number(userSessions[sessionId]?.numberPeople) || 0;
  const operation = typeUpdate[0]; // 'add' | 'remove'
  if (operation === "add") {
    newCount += count;
  } else if (operation === "remove") {
    newCount -= count;
  }
  newCount = newCount > 0 ? newCount : 0;
  userSessions[sessionId] = {
    ...userSessions[sessionId],
    ...{
      numberPeople: newCount,
      "numberPeople.original": `${newCount}`,
    },
  };

  agent.context.set({
    name: "ticket_booking",
    lifespan: 5,
    parameters: userSessions[sessionId],
  });
}

function formatTime(time) {
  // Chuỗi ISO có múi giờ (vd "2026-11-28T12:00:00+07:00"): lấy luôn "12:00" ghi trong chuỗi,
  // không đổi qua múi giờ của server (server chạy UTC thì cách cũ sẽ ra 05:00).
  if (typeof time === "string") {
    const m = /T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?[+-]\d{2}:?\d{2}$/.exec(
      time,
    );
    if (m) return `${m[1]}:${m[2]}`;
  }
  const t = new Date(time);
  return `${t.getHours().toString().padStart(2, "0")}:${t.getMinutes().toString().padStart(2, "0")}`;
}

function formatDate(date) {
  const options = {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    // hour: '2-digit',
    // minute: '2-digit',
    // second: '2-digit',
    // hour12: false
  };
  return new Date(date).toLocaleDateString("vi-VN", options);
}

async function handle_Start_Booking(agent) {
  applyTextParsing(agent);
  const ticketParams = agent.context.get("ticket_booking")?.parameters;
  if (ticketParams?.date_custom) {
    ticketParams.date = convertDate(ticketParams.date_custom);
    ticketParams["date.original"] = ticketParams["date_custom.original"];
  }
  setDataBooking(agent);
  const dataBooking = getDataBooking(agent);
  const { full, result } = await check_Exit_Param(agent, dataBooking);

  if (!full) {
    agent.add(
      `${result} để có thể giúp cậu ${dataBooking["action.original"] || "đặt vé"} `,
    );
  } else {
    agent.add(result);
  }
}

async function handle_Provide_date(agent) {
  if (await handleBookingText(agent)) return;
  let date = agent.parameters.date;
  const ticketParams = agent.context.get("ticket_booking")?.parameters;
  if (!date && ticketParams?.date_custom) {
    date = convertDate(ticketParams.date_custom);

    ticketParams.date = convertDate(ticketParams.date_custom);
    ticketParams["date.original"] = ticketParams["date_custom.original"];
  }
  await setDataBooking(agent);
  const dataBooking = getDataBooking(agent);
  const { full, result } = await check_Exit_Param(agent, dataBooking);

  if (date) {
    agent.add(result);
  } else {
    agent.add(
      "Xin lỗi, tớ vẫn chưa thấy thời gian cậu bạn muốn đặt. Hãy cung cấp lại cho tớ!",
    );
  }
}

async function handle_Provide_time(agent) {
  if (await handleBookingText(agent)) return;
  const time = agent.parameters.time;
  await setDataBooking(agent);
  const dataBooking = getDataBooking(agent);
  const { full, result } = await check_Exit_Param(agent, dataBooking);

  if (time) {
    const hasDate = dataBooking.hasOwnProperty("date") && dataBooking.date;

    if (hasDate) {
      agent.add(result);
    } else {
      agent.add(
        `Hãy cho tớ thời gian (ngày) để có thể giúp cậu kiểm tra khung giờ này.`,
      );
    }
  } else {
    agent.add(
      "Xin lỗi, tớ vẫn chưa thấy khung giờ cậu muốn đặt. Hãy cung cấp lại cho tớ!",
    );
  }
}

async function handle_Provide_number_people(agent) {
  if (await handleBookingText(agent)) return;
  const { numberPeople, updatePeople } = agent.parameters;

  if (updatePeople && updatePeople.length > 0 && numberPeople) {
    await handleUpdatePeople(agent, Number(numberPeople), updatePeople);
  } else {
    await setDataBooking(agent);
  }
  const dataBooking = getDataBooking(agent);
  const { full, result } = await check_Exit_Param(agent, dataBooking);

  if (numberPeople) {
    agent.add(result);
  } else {
    agent.add(
      "Tớ chưa thấy số lượng người cậu muốn đặt. Hãy cung cấp lại cho tớ!",
    );
  }
}

async function handle_Provide_table(agent) {
  if (await handleBookingText(agent)) return;
  const arrTable = agent.parameters.arrTable;
  await setDataBooking(agent);
  const dataBooking = getDataBooking(agent);
  const { full, result } = await check_Exit_Param(agent, dataBooking);

  if (arrTable && arrTable.length > 0) {
    agent.add(result);
  } else {
    agent.add("Xin lỗi, tớ vẫn chưa thấy bàn cậu muốn chọn!");
  }
}

async function handle_Confirm_booking(agent) {
  const dataBooking = getDataBooking(agent);
  const { full, result, fitdata } = await check_Exit_Param(agent, dataBooking);
  const key = sessionKey(agent.session);

  if (full && fitdata) {
    // Đặt vé tại đây
    const session = userSessions[agent.session] || {};
    const dataTicket = {
      timeType: dataBooking.timeType || session.timeType,
      date: dataBooking.date,
      phoneCustomer: session.phoneCustomer || dataBooking.phoneCustomer,
      nameCustomer: session.nameCustomer || dataBooking.nameCustomer,
      email: session.email || dataBooking.email,
      numberPeople: Number(dataBooking.numberPeople),
      arrIdTable: session.arrIdTable,
      // Chỉ gửi menuId + size + quantity, giá do createTicketByCustomer tự tính từ DB
      items: dishSelections[key] || [],
    };
    const resultBooking =
      await ticketServices.createTicketByCustomer(dataTicket);
    if (resultBooking.errCode === 0) {
      await agent.add(`${dataBooking["action.original"] || "Đặt bàn"} thành công! Hãy kiểm tra lại vé của bạn trên hệ thống. Khi đến nhà hàng cậu hãy nhớ mang theo E-Ticket này nha.
                \nCảm ơn cậu đã tin tưởng và lựa chọn dịch vụ của chúng tớ. Hẹn gặp lại cậu! 😘😘😘`);
      agent.context.set({
        name: "ticket_booking",
        lifespan: 0,
      });
      // Báo cho chatBotController/app biết đã đặt xong để xóa giỏ món
      agent.context.set({
        name: "booking_done",
        lifespan: 1,
        parameters: { ticketId: resultBooking.ticketId },
      });
      delete dishSelections[key];
      Object.keys(userSessions[agent.session] || {}).forEach((k) => {
        if (!["nameCustomer", "email", "phoneCustomer"].includes(k)) {
          delete userSessions[agent.session][k];
        }
      });
    } else {
      let nextStep = "collecting";
      let message = resultBooking.errMessage;
      if (resultBooking.errCode === 4) {
        nextStep = "choose_table";
      } else if (resultBooking.errCode === 5) {
        // Món không còn / không hợp lệ: xóa danh sách món để khách chọn lại
        delete dishSelections[key];
        nextStep = "choose_dishes";
        message =
          'Có món không còn bán hoặc không hợp lệ. Cậu nhấn nút "Chọn món" để chọn lại giúp tớ nhé.';
      }
      userSessions[agent.session] = {
        ...userSessions[agent.session],
        ...{ fitdata: false },
      };
      await agent.context.set({
        name: "ticket_booking",
        lifespan: 5,
        parameters: {
          ...dataBooking,
          // bàn vừa bị người khác đặt: xóa lựa chọn cũ để khách chọn lại
          ...(resultBooking.errCode === 4
            ? { arrTableIds: [], arrTable: [] }
            : {}),
          ...{ fitdata: false, chatStep: nextStep },
        },
      });
      agent.add(message);
    }
  } else {
    agent.add("Chưa thể xác nhận. " + result);
  }
}

async function handle_Cancle_booking(agent) {
  agent.context.set({
    name: "ticket_booking",
    lifespan: 0,
  });
  delete dishSelections[sessionKey(agent.session)];
  delete tableSelections[sessionKey(agent.session)];
  Object.keys(userSessions[agent.session] || {}).forEach((key) => {
    if (!["nameCustomer", "email", "phoneCustomer"].includes(key)) {
      delete userSessions[agent.session][key];
    }
  });
  agent.add(
    "Tớ đã hủy quá trình đặt vé. Thật tiếc quá hẹn gặp lại cậu lần sau!",
  );
}

// Event TABLES_SELECTED: app vừa gửi danh sách bàn khách chọn trên giao diện (đã lưu vào tableSelections)
async function handle_Provide_tables(agent) {
  const key = sessionKey(agent.session);
  const ticketContext = agent.context.get("ticket_booking");
  if (!ticketContext) {
    delete tableSelections[key];
    agent.add(
      'Phiên đặt bàn của cậu đã hết hạn rồi. Cậu hãy nói "đặt bàn" để bắt đầu lại nhé!',
    );
    return;
  }
  const ids = tableSelections[key] || [];
  delete tableSelections[key];
  // Ghi đè bàn đã chọn (chỉ giữ id từ giao diện), rồi để check_Fit_Param kiểm tra với DB
  userSessions[agent.session] = {
    ...userSessions[agent.session],
    arrTableIds: ids,
    arrTable: [],
  };
  agent.context.set({
    name: "ticket_booking",
    lifespan: 5,
    parameters: { ...ticketContext.parameters, arrTableIds: ids, arrTable: [] },
  });
  await setDataBooking(agent);
  const { result } = await check_Exit_Param(agent, getDataBooking(agent));
  agent.add(result);
}

// Khách muốn chọn lại / đổi bàn (món đã chọn vẫn được giữ)
async function handle_Choose_tables(agent) {
  const ticketContext = agent.context.get("ticket_booking");
  if (!ticketContext) {
    agent.add('Cậu hãy nói "đặt bàn" để mình bắt đầu chọn bàn nhé!');
    return;
  }
  userSessions[agent.session] = {
    ...userSessions[agent.session],
    arrTableIds: [],
    arrTable: [],
  };
  agent.context.set({
    name: "ticket_booking",
    lifespan: 5,
    parameters: { ...ticketContext.parameters, arrTableIds: [], arrTable: [] },
  });
  await setDataBooking(agent);
  // Đủ ngày, giờ, số người: kết quả là lời nhắc nhấn "Chọn bàn"; còn thiếu thì báo thiếu gì
  const { result } = await check_Exit_Param(agent, getDataBooking(agent));
  agent.add(result);
}

// Event DISHES_SELECTED: app vừa gửi danh sách món khách chọn (đã lưu vào dishSelections)
async function handle_Provide_dishes(agent) {
  if (!agent.context.get("ticket_booking")) {
    delete dishSelections[sessionKey(agent.session)];
    agent.add(
      'Phiên đặt bàn của cậu đã hết hạn rồi. Cậu hãy nói "đặt bàn" để bắt đầu lại nhé!',
    );
    return;
  }
  await setDataBooking(agent);
  const dataBooking = getDataBooking(agent);
  const { result } = await check_Exit_Param(agent, dataBooking);
  agent.add(result);
}

// Khách muốn chọn / đổi / thêm món
async function handle_Choose_dishes(agent) {
  await setDataBooking(agent);
  const dataBooking = getDataBooking(agent);
  const { result, step } = await check_Exit_Param(agent, dataBooking);

  if (step === "choose_dishes" || step === "ready") {
    // Đã đủ ngày, giờ, người, bàn: mở giao diện chọn món (giữ nguyên món đã chọn)
    const ticketContext = agent.context.get("ticket_booking");
    agent.context.set({
      name: "ticket_booking",
      lifespan: 5,
      parameters: {
        ...(ticketContext ? ticketContext.parameters : {}),
        fitdata: false,
        chatStep: "choose_dishes",
      },
    });
    agent.add('Cậu nhấn nút "Chọn món" bên dưới để chọn hoặc đổi món nhé.');
  } else {
    agent.add(`Mình cần hoàn tất bước đặt bàn trước đã. ${result}`);
  }
}

let handleWebHookChatBot = async (req, res) => {
  let agent = new WebhookClient({ request: req, response: res });
  // const sessionId = agent.session;
  // console.log(req?.rawHeaders);
  // if (req.headers.authorization && req.headers.authorization.split(' ')[0] === 'Bearer') {
  //     console.log("của dialog: ", req.headers.authorization.split(' ')[1]);
  // }
  // if (!userSessions[sessionId]) {
  //     userSessions[sessionId] = {
  //         ...req?.user
  //     };
  // }
  // console.log(req?.user || null);
  // console.log(userSessions[sessionId]);
  let intentMap = new Map();
  // Cần 1 bước middleware để kiểm tra mức độ ưu tiên của intent
  // Để đảm bảo rằng context của intent đó cần được hoàn thành trước khi qua intent khác
  intentMap.set("Default Welcome Intent", handleWelcome);
  intentMap.set("Default Fallback Intent", handleFallback);
  intentMap.set("Opening_Hours", handleOpening_Hours);
  intentMap.set("Concept_Buffet", handle_Concept_Buffet);
  intentMap.set("Concept_Chicken", handle_Concept_Chicken);
  intentMap.set("Special_Occasions", handle_Special_Occasions);
  intentMap.set("list_food", handle_list_food);
  intentMap.set("Location", hanlde_Location);
  intentMap.set("Thanks", hanldeThanks);

  intentMap.set("Start_ticket_booking", handle_Start_Booking);
  intentMap.set("Provide_date", handle_Provide_date);
  intentMap.set("Active_day", hanldeActive_day);
  intentMap.set("Provide_time", handle_Provide_time);
  intentMap.set("Provide_number_people", handle_Provide_number_people);
  intentMap.set("Provide_table", handle_Provide_table);
  intentMap.set("Confirm_booking", handle_Confirm_booking);
  intentMap.set("Cancle_booking", handle_Cancle_booking);
  intentMap.set("Provide_dishes", handle_Provide_dishes);
  intentMap.set("Choose_dishes", handle_Choose_dishes);
  intentMap.set("Provide_tables", handle_Provide_tables);
  intentMap.set("Choose_tables", handle_Choose_tables);

  agent.handleRequest(intentMap);
};

module.exports = {
  handleWebHookChatBot,
};
