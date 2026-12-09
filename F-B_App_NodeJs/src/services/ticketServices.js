import db from '../models/index';
require('dotenv').config();
const Sequelize = require('sequelize');
const { default: axios } = require("axios");
import sendMailServices from './sendMailServices';
import tableServices from './tableServices';
import deviceServices from './deviceServices';
import notificationServices from './notificationServices';
import userServices from './userServices';

import { v4 as uuidv4 } from 'uuid';
const Op = Sequelize.Op;
const fs = require('fs');
const path = require('path');
const moment = require('moment');
const { Kafka, Partitioners, logLevel } = require('kafkajs');
const { Mutex } = require('async-mutex');
// Khởi tạo một Mutex
const mutex = new Mutex();

const kafka = new Kafka({
    clientId: 'my-app',
    brokers: ['localhost:9092'],
    logLevel: logLevel.ERROR
})

// const producerKafka = kafka.producer({ createPartitioner: Partitioners.LegacyPartitioner });
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const CHUNK_SIZE = 100; // Expo giới hạn tối đa 100 message mỗi request

const getUnitPrice = (menu, size) => {
  if (!menu.many_sizes) return menu.price_L;
  const map = { S: menu.price_S, M: menu.price_M, L: menu.price_L };
  return map[size] ?? null;
};

// items: [{ menuId, size, quantity, note }]
let buildOrderItems = async (items, source) => {
  if (!Array.isArray(items) || items.length === 0) return { error: "EMPTY" };

  // gộp trùng menuId+size
  const merged = new Map();
  for (const it of items) {
    const qty = parseInt(it.quantity, 10);
    if (!it.menuId || !qty || qty <= 0 || qty > 99) return { error: "INVALID" };
    const key = `${it.menuId}_${it.size || ""}`;
    const old = merged.get(key);
    merged.set(
      key,
      old ? { ...old, quantity: old.quantity + qty } : { ...it, quantity: qty },
    );
  }

  const menus = await db.Menu.findAll({
    where: { id: [...new Set([...merged.values()].map((i) => i.menuId))] },
    raw: true,
  });
  const menuById = new Map(menus.map((m) => [m.id, m]));

  const rows = [];
  let total = 0;
  for (const it of merged.values()) {
    const menu = menuById.get(+it.menuId);
    if (!menu) return { error: "NOT_FOUND", menuId: it.menuId };
    const unitPrice = getUnitPrice(menu, it.size);
    if (!unitPrice) return { error: "INVALID_SIZE", menuId: it.menuId };
    rows.push({
      menuId: menu.id,
      dishName: menu.name,
      size: menu.many_sizes ? it.size : null,
      unitPrice,
      quantity: it.quantity,
      note: it.note || null,
      source,
    });
    total += unitPrice * it.quantity;
  }
  return { rows, total };
};

let attachDishes = async (tickets) => {
  const ids = tickets.map((t) => t.id);
  if (!ids.length) return;
  const dishes = await db.TicketDish.findAll({
    where: { ticketId: ids },
    order: [["id", "ASC"]],
    raw: true,
  });
  const byTicket = {};
  dishes.forEach((d) =>
    (byTicket[d.ticketId] = byTicket[d.ticketId] || []).push(d),
  );
  tickets.forEach((t) => (t.dishes = byTicket[t.id] || []));
};

let getAllTicket = (dataInput) => {
    return new Promise(async (resolve, reject) => {
        try {
            let ticket = [];
            if (!dataInput.date) {
                const today = new Date();
                today.setUTCHours(0, 0, 0, 0);

                ticket = await db.Ticket.findAll({
                    include: [
                        { model: db.User, as: 'staffData', attributes: ['id', 'fullName'] },
                        { model: db.Schedule, as: 'scheduleData', attributes: ['id', 'date', 'timeType'] },
                        // { model: db.Table },
                    ],
                    // where: {
                    //     payToken: { [Op.not]: null },
                    // },
                    where: {
                        '$scheduleData.date$': {
                            [Op.gte]: today
                        },
                    },
                    order: [[db.Sequelize.col('createdAt'), 'ASC']],
                    raw: true,
                    nest: true
                });
            } else {
                const today = new Date(dataInput.date);
                today.setUTCHours(0, 0, 0, 0); // Đặt giờ, phút, giây và millisecond về 0 để có thời điểm bắt đầu ngày

                const tomorrow = new Date(today);
                tomorrow.setUTCDate(today.getUTCDate() + 1);

                if (dataInput.dataSearch === 'All' || dataInput.dataSearch === '') {
                    ticket = await db.Ticket.findAll({
                        include: [
                            { model: db.User, as: 'staffData', attributes: ['id', 'fullName'] },
                            { model: db.Schedule, as: 'scheduleData', attributes: ['id', 'date', 'timeType'] },
                            // { model: db.Table },
                        ],
                        where: {
                            '$scheduleData.date$': today,
                        },
                        // where: {
                        //     createdAt: {
                        //         [db.Sequelize.Op.between]: [today, tomorrow],
                        //     },
                        // },
                        order: [[db.Sequelize.col('createdAt'), 'ASC']],
                        raw: true,
                        nest: true
                    });
                } else {
                    ticket = await db.Ticket.findAll({
                        include: [
                            { model: db.User, as: 'staffData', attributes: ['id', 'fullName'] },
                            { model: db.Schedule, as: 'scheduleData', attributes: ['id', 'date', 'timeType'] },
                        ],
                        where: {
                            [Op.or]: [
                                db.sequelize.literal(`CAST("Ticket"."id" AS TEXT) = '${parseInt(dataInput.dataSearch.toString(), 10)}'`),
                                { nameCustomer: { [Op.iLike]: '%' + dataInput.dataSearch + '%' } },
                                { phoneCustomer: dataInput.dataSearch }
                            ],
                            // createdAt: {
                            //     [Sequelize.Op.between]: [today, tomorrow],
                            // },
                            where: {
                                '$scheduleData.date$': today,
                            },
                        },
                        order: [[db.Sequelize.col('createdAt'), 'ASC']],
                        raw: true,
                        nest: true
                    });
                }
            }

            for (let j = 0; j < ticket.length; j++) {
                let timeSlot = await db.Allcode.findOne({
                    where: { keyMap: ticket[j].scheduleData.timeType },
                    attributes: ['valueVi', 'valueEn']
                })
                ticket[j].timeSlot = await timeSlot;
            }

            for (let i = 0; i < ticket.length; i++) {
                let table = await db.Ticket.findAll({
                    where: { id: ticket[i].id },
                    include: [
                        { model: db.Table },
                    ],
                    raw: true,
                    nest: true
                })
                let tableString = '';
                let groupTable = ''
                table.map(item => {
                    switch (item.Tables.idGroup) {
                        case 1:
                            groupTable = 'A'
                            break;
                        case 2:
                            groupTable = 'B'
                            break;
                        case 3:
                            groupTable = 'C'
                            break;
                        case 4:
                            groupTable = 'D'
                            break;
                        case 5:
                            groupTable = 'E'
                            break;
                        case 6:
                            groupTable = 'F'
                            break;
                        case 7:
                            groupTable = 'G'
                            break;
                        default:
                            break;
                    }
                    tableString = tableString + item.Tables.maxPeople + groupTable + item.Tables.tableNumber + ', '
                })
                ticket[i].tableString = tableString.slice(0, -2);
            }

            await attachDishes(ticket);
            resolve(ticket);
        } catch (error) {
            reject(error);
        }
    });
}

let getCustomerTicket = (emailCustomer) => {
    return new Promise(async (resolve, reject) => {
        try {
            let ticketArr = await db.Ticket.findAll({
                include: [
                    { model: db.User, as: 'staffData', attributes: ['id', 'fullName'] },
                    { model: db.Schedule, as: 'scheduleData', attributes: ['id', 'date', 'timeType'] },
                    // { model: db.Table },
                ],
                where: {
                    emailCustomer: emailCustomer
                },
                order: [
                    ['createdAt', 'DESC'],
                ],
                raw: true,
                nest: true
            });

            for (let j = 0; j < ticketArr.length; j++) {
                let timeSlot = await db.Allcode.findOne({
                    where: { keyMap: ticketArr[j].scheduleData.timeType },
                    attributes: ['valueVi', 'valueEn']
                })
                ticketArr[j].timeSlot = await timeSlot;
            }

            for (let i = 0; i < ticketArr.length; i++) {
                let table = await db.Ticket.findAll({
                    where: { id: ticketArr[i].id },
                    include: [
                        { model: db.Table },
                    ],
                    raw: true,
                    nest: true
                })
                let tableString = '';
                let groupTable = ''
                table.map(item => {
                    switch (item.Tables.idGroup) {
                        case 1:
                            groupTable = 'A'
                            break;
                        case 2:
                            groupTable = 'B'
                            break;
                        case 3:
                            groupTable = 'C'
                            break;
                        case 4:
                            groupTable = 'D'
                            break;
                        case 5:
                            groupTable = 'E'
                            break;
                        case 6:
                            groupTable = 'F'
                            break;
                        case 7:
                            groupTable = 'G'
                            break;
                        default:
                            break;
                    }
                    tableString = tableString + item.Tables.maxPeople + groupTable + item.Tables.tableNumber + ', '
                })
                ticketArr[i].tableString = tableString.slice(0, -2);
            }
            await attachDishes(ticketArr);
            resolve(ticketArr);
        } catch (error) {
            reject(error);
        }
    })
}

let getTicketById = (idTicket) => {
    return new Promise(async (resolve, reject) => {
        try {
            if (idTicket) {
                let ticket = await db.Ticket.findOne({
                    include: [
                        { model: db.User, as: 'staffData', attributes: ['id', 'fullName'] },
                        { model: db.Schedule, as: 'scheduleData', attributes: ['id', 'date', 'timeType'] },
                        // { model: db.Table },
                    ],
                    where: {
                        id: idTicket
                    },
                    order: [[db.Sequelize.col('createdAt'), 'ASC']],
                    raw: true,
                    nest: true
                })

                if (ticket) {
                    let timeSlot = await db.Allcode.findOne({
                        where: { keyMap: ticket.scheduleData.timeType },
                        attributes: ['valueVi', 'valueEn']
                    })
                    ticket.timeSlot = await timeSlot;

                    let table = await db.Ticket.findAll({
                        where: { id: ticket.id },
                        include: [
                            { model: db.Table },
                        ],
                        raw: true,
                        nest: true
                    })
                    let tableString = '';
                    let groupTable = ''
                    table.map(item => {
                        switch (item.Tables.idGroup) {
                            case 1:
                                groupTable = 'A'
                                break;
                            case 2:
                                groupTable = 'B'
                                break;
                            case 3:
                                groupTable = 'C'
                                break;
                            case 4:
                                groupTable = 'D'
                                break;
                            case 5:
                                groupTable = 'E'
                                break;
                            case 6:
                                groupTable = 'F'
                                break;
                            case 7:
                                groupTable = 'G'
                                break;
                            default:
                                break;
                        }
                        tableString = tableString + item.Tables.maxPeople + groupTable + item.Tables.tableNumber + ', '
                    })
                    ticket.tableString = tableString.slice(0, -2);

                    await attachDishes([ticket]);
                    resolve({
                        errCode: 0,
                        errMessage: 'Get Ticket Success',
                        ticket
                    });
                } else {
                    resolve({
                        errCode: 2,
                        errMessage: "Ticket code doesn't exist",
                    })
                }
            } else {
                resolve({
                    errCode: 1,
                    errMessage: 'Missing parameter!',
                })
            }
        } catch (error) {
            reject(error);
        }
    })
}

let getSummaryTicket = (date) => {
    return new Promise(async (resolve, reject) => {
        try {
            const today = new Date(date);
            today.setUTCHours(0, 0, 0, 0); // Đặt giờ, phút, giây và millisecond về 0 để có thời điểm bắt đầu ngày

            const tomorrow = new Date(today);
            tomorrow.setDate(today.getDate() + 1);

            let summaryTicket = await db.Ticket.findAll({
                attributes: [
                    [
                        db.Sequelize.fn(
                            'SUM',
                            db.Sequelize.literal('("bill" + "priceOrder")')
                        ),
                        'totalRevenue',
                    ],
                    [db.Sequelize.fn('COUNT', db.Sequelize.col('Ticket.id')), 'totalTicket'],
                    [db.Sequelize.fn('SUM', db.Sequelize.col('Ticket.numberPeople')), 'totalCustomer'],
                    [db.Sequelize.fn('SUM', db.Sequelize.col('Ticket.numberAdult')), 'numberAdult'],
                    [db.Sequelize.fn('SUM', db.Sequelize.col('Ticket.numberKid')), 'numberKid'],
                    [db.Sequelize.fn('SUM', db.Sequelize.col('Ticket.numberAdultBest')), 'numberAdultBest'],
                    [db.Sequelize.fn('SUM', db.Sequelize.col('Ticket.numberKidBest')), 'numberKidBest'],
                    [
                        db.Sequelize.fn(
                            'COUNT',
                            db.Sequelize.literal('CASE WHEN "emailCustomer" IS NULL THEN 1 ELSE NULL END')
                        ),
                        'totalBasic'
                    ],
                    [
                        db.Sequelize.fn(
                            'COUNT',
                            db.Sequelize.literal('CASE WHEN "emailCustomer" IS NOT NULL THEN 1 ELSE NULL END')
                        ),
                        'totalOnline'
                    ]
                ],
                include: [
                    { model: db.Schedule, as: 'scheduleData', attributes: ['date'] },
                ],
                where: {
                    '$scheduleData.date$': today,
                    // payStatus: true,
                },
                group: ['scheduleData.date',],
                raw: true,
                nest: true
            });

            resolve(summaryTicket);

        } catch (error) {
            reject(error);
        }
    });
}

let buildUrlEmail = (idTicket, payToken) => {
    let result = `${process.env.URL_REACT}/verify-ticket?payToken=${payToken}&ticketId=${idTicket}`;

    return result
}

let buildUrlEmailCancle = (idTicket, payToken) => {
    let result = `${process.env.URL_REACT}/verify-ticket?cancle=${true}&payToken=${payToken}&ticketId=${idTicket}`;

    return result
}

// Sử dụng một promise để ghi file
const writeFilePromise = (filePath, base64Data) => {
    return new Promise((resolve, reject) => {
        fs.writeFile(filePath, base64Data, 'base64', (err) => {
            if (err) {
                reject(err);
            } else {
                resolve();
            }
        });
    });
};

// Sử dụng một promise để xóa file
const unlinkPromise = (filePath) => {
    return new Promise((resolve, reject) => {
        fs.unlink(filePath, (err) => {
            if (err) {
                console.error("Lỗi khi xóa file:", err);
                reject(err);
            } else {
                resolve();
            }
        });
    });
};

let checkHoliday = (date) => {
    let dateInput = new Date(date);
    var day = dateInput.getDate();
    var month = dateInput.getMonth() + 1;
    var formattedDate = (month < 10 ? '0' : '') + month + '-' + (day < 10 ? '0' : '') + day;
    const holidayDates = JSON.parse(process.env.HOLIDAY_DATES);
    if (holidayDates.includes(formattedDate)) {
        return true;
    } else {
        return false;
    }
}

// let sendNotificationKafka = async (ticket) => {
//     let arrUserManager = await userServices.getAllUserByRole(['R0', 'R1']);
//     const message = {
//         title: "Confirm Booking",
//         body: "New booking requires confirmation.",
//         data: { idTicket: ticket.id },
//         // badge: 1
//     }

//     await notificationServices.createNotification(arrUserManager, message);
//     // let badge = await notificationServices.getNotifiNotRead(['R0', 'R1']);
//     // lấy số lượng thông báo chưa đọc của từng manager ( badge )

//     // lấy arr pushToken của user có role là R0 và R1
//     message.to = await deviceServices.getPushToken(['R0', 'R1']);

//     try {
//         await producerKafka.connect();
//         await producerKafka.send({
//             topic: 'ticket-notifications',
//             messages: [
//                 { value: JSON.stringify(message) },
//             ],
//         });
//     } catch (errorKafka) {
//         console.error("Failed to connect to Kafka broker:", errorKafka.message);
//         if (errorKafka.retriable) {
//             console.log("This error is retriable, Kafka will attempt to reconnect.");
//         } else {
//             console.log("This error is non-retriable. Please check your Kafka configuration.");
//         }
//     } finally {
//         await producerKafka.disconnect();
//     }
// }

const chunk = (arr, size) => {
  const result = [];
  for (let i = 0; i < arr.length; i += size) {
    result.push(arr.slice(i, i + size));
  }
  return result;
};

let sendNotification = async (ticket, arrayRole) => {
  const message = {
    title: "Confirm Booking",
    body: "Đơn đặt mới cần xác nhận.",
    data: { idTicket: ticket.id },
    // badge: 1
  };

  // 1. Lưu notification vào DB cho các manager
  const arrUserManager = await userServices.getAllUserByRole(arrayRole);
  await notificationServices.createNotification(arrUserManager, message);

  // 2. Lấy push token của R0, R1
  const pushTokens = await deviceServices.getPushToken(arrayRole);
  if (!pushTokens || pushTokens.length === 0) return;

  // 3. Gửi push trực tiếp tới Expo (mỗi token 1 message, chia chunk 100)
  const messages = pushTokens.map((token) => ({ ...message, to: token }));

  for (const batch of chunk(messages, CHUNK_SIZE)) {
    try {
      const res = await axios.post(EXPO_PUSH_URL, batch, {
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
      });

      // Expo trả về ticket cho từng message, kiểm tra lỗi từng token
      res.data?.data?.forEach((item, i) => {
        if (item.status === "error") {
          console.error(
            `Push failed for ${batch[i].to}:`,
            item.message,
            item.details?.error,
          );
          // item.details.error === 'DeviceNotRegistered' => nên xoá token này khỏi DB
        }
      });
    } catch (error) {
      console.error("Failed to send push notification:", error.message);
    }
  }
};

let createTicketByCustomer = (dataTicket) => {
    return new Promise(async (resolve, reject) => {
        console.log(dataTicket);
        const release = await mutex.acquire();
        try {
            if (!dataTicket || !dataTicket.timeType || !dataTicket.date ||
                !dataTicket.phoneCustomer || !dataTicket.nameCustomer || !dataTicket.email ||
                // OLD_BUFFET
                // !dataTicket.numberTicketType ||
                !dataTicket.numberPeople ||
                !dataTicket.arrIdTable || dataTicket.arrIdTable.length <= 0
            ) {
                resolve({
                    errCode: 1,
                    errMessage: 'Missing inputs parameterrrrrrr !'
                });
                release();
                return;
            } else {
                // arrTable này sẽ là những ghế không thể chọn, vì đã có người chọn trước
                let tableNotEmpty = await tableServices.getTableEmptyByScheduleToBooking({
                    date: dataTicket.date,
                    timeType: dataTicket.timeType
                });

                let arrIdTableCheck = []
                let arrGroupTable = [];
                for (let i = 0; i < dataTicket.arrIdTable.length; i++) {
                    let idTableFind = await db.Table.findOne({
                        where: {
                            id: dataTicket.arrIdTable[i],
                            status: true
                        }
                    });
                    if (idTableFind) {
                        arrIdTableCheck.push(idTableFind);
                        arrGroupTable.push(idTableFind.idGroup);
                    }
                }


                if (!arrIdTableCheck || arrIdTableCheck.length != dataTicket.arrIdTable.length
                ) {
                    resolve({
                        errCode: 2,
                        errMessage: "Tớ không tìm ra bàn này",
                    });
                } else {
                    let hasCommonId = arrIdTableCheck.some(elementA => tableNotEmpty.some(elementB => elementB.id === elementA.id));
                    if (hasCommonId) {
                        resolve({
                            errCode: 4,
                            errMessage: "Cậu chậm tay rồi, bàn này vừa được đặt bởi một vị khách khác, cậu hãy chọn lại bàn khác nhé",
                        });
                    } else {
                        // OLD_BUFFET
                        // let price = 0;
                        // let numberAdultBest = dataTicket.numberTicketType.numberAdultBest;
                        // let numberKidBest = dataTicket.numberTicketType.numberKidBest;

                        // let isHoliday = checkHoliday(dataTicket.date);
                        // if (isHoliday) {
                        //     price = (numberAdultBest * process.env.PRICE_TICKET_ADULT_HOLIDAY)
                        //         + (numberKidBest * process.env.PRICE_TICKET_KID_HOLIDAY)
                        // } else {
                        //     price = (numberAdultBest * process.env.PRICE_TICKET_ADULT_BEST)
                        //         + (numberKidBest * process.env.PRICE_TICKET_KID_BEST)
                        // }

                        // let numberPeople = (
                        //     numberAdultBest * 1 + numberKidBest * 1
                        // )

                        // Build danh sách món ăn và tính tổng tiền
                        let order = { rows: [], total: 0 };
                        if (dataTicket.items && dataTicket.items.length > 0) {
                          order = await buildOrderItems(
                            dataTicket.items,
                            "ONLINE",
                          );
                          if (order.error) {
                            release();
                            return resolve({
                              errCode: 5,
                              errMessage: "Món ăn không hợp lệ hoặc không còn",
                              detail: order,
                            });
                          }
                        }


                        let arrSchedule = await db.Schedule.findOne({
                            where: {
                                date: new Date(dataTicket.date).setUTCHours(0, 0, 0, 0),
                                timeType: dataTicket.timeType,
                                idGroup: arrGroupTable
                            }
                        })

                        // OLD_BUFFET
                        // let ticketType = "";

                        // if (numberAdultBest > 0) {
                        //     ticketType = ticketType + numberAdultBest + " vé người lớn ( online ), "
                        // }
                        // if (numberKidBest > 0) {
                        //     ticketType = ticketType + numberKidBest + " vé trẻ em ( online )"
                        // }

                        if (!arrSchedule) {
                          resolve({
                            errCode: 2,
                            errMessage: "Không tìm thấy lịch của khung giờ này",
                          });
                        }else{
                            let transaction;
                            try {
                              transaction = await db.sequelize.transaction();
                              const payToken = uuidv4();

                              // OLD_BUFFET
                              // let ticket = await db.Ticket.create({
                              //     idSchedule: arrSchedule.id,
                              //     phoneCustomer: dataTicket.phoneCustomer,
                              //     nameCustomer: dataTicket.nameCustomer,
                              //     emailCustomer: dataTicket.email,
                              //     numberPeople: numberPeople,
                              //     ticketType: ticketType,
                              //     numberAdultBest: numberAdultBest,
                              //     numberKidBest: numberKidBest,
                              //     idStaff: 0,
                              //     bill: price,
                              //     payToken,
                              //     payStatus: false,
                              //     receiveStatus: false
                              // }, transaction)
                              let ticket = await db.Ticket.create(
                                {
                                  idSchedule: arrSchedule.id,
                                  phoneCustomer: dataTicket.phoneCustomer,
                                  nameCustomer: dataTicket.nameCustomer,
                                  emailCustomer: dataTicket.email,
                                  numberPeople: dataTicket.numberPeople,
                                  bookingType: "A_LA_CARTE",
                                  ticketType: "ONLINE",
                                  idStaff: 0,
                                  bill: order.total,
                                  priceOrder: 0,
                                  payToken: payToken,
                                  payStatus: false,
                                  receiveStatus: false,
                                },
                                { transaction },
                              );

                              // Liên kết Ticket với các bản ghi Table thông qua mô hình trung gian TicketTable
                              if (ticket) {
                                await ticket.addTables(dataTicket.arrIdTable, {
                                  transaction,
                                });

                                // THỰC HIỆN GỬI EMAIL ĐẾN ADMIN
                                // try {
                                //     const dateToMail = new Date(dataTicket.date);
                                //     var day = dateToMail.getDate();
                                //     var month = dateToMail.getMonth() + 1; // Lưu ý: Tháng bắt đầu từ 0 nên cần cộng thêm 1
                                //     var year = dateToMail.getFullYear();

                                //     // Định dạng lại ngày, tháng, năm theo định dạng mong muốn (dd/MM/YYYY)
                                //     var formattedDate = (day < 10 ? '0' : '') + day + '/' + (month < 10 ? '0' : '') + month + '/' + year;

                                //     let timeSlot = await db.Allcode.findOne({
                                //         where: { keyMap: dataTicket.timeType },
                                //         attributes: ['valueVi', 'valueEn']
                                //     })

                                //     try {
                                //         // Thực hiện gửi email
                                //         await sendMailServices.handleSendMailSystemTicket({
                                //             formattedDate,
                                //             timeType: timeSlot.valueVi,
                                //             phoneCustomer: dataTicket.phoneCustomer,
                                //             nameCustomer: dataTicket.nameCustomer,
                                //             emailCustomer: dataTicket.email,
                                //             numberAdultBest: ticket.numberAdultBest,
                                //             numberKidBest: ticket.numberKidBest,
                                //             bill: ticket.bill,
                                //         });

                                //         // Commit transaction nếu mọi thứ thành công
                                //         await transaction.commit();
                                //         resolve({
                                //             errCode: 0,
                                //             errMessage: "Create a new ticket success",
                                //             ticketId
                                //         });
                                //     } catch (error) {
                                //         // Nếu gặp lỗi khi gửi email, rollback transaction
                                //         await transaction.rollback();
                                //         console.error('Lỗi khi gửi email:', error);
                                //         resolve({
                                //             errCode: 6,
                                //             errMessage: "Lỗi khi gửi email.",
                                //         });
                                //     }

                                // } catch (error) {
                                //     await transaction.rollback();
                                //     console.error('Có lỗi xảy ra:', error);
                                //     resolve({
                                //         errCode: 6,
                                //         errMessage: "Lỗi khi gửi email.",
                                //     });
                                // }
                                if (order.rows.length) {
                                  await db.TicketDish.bulkCreate(
                                    order.rows.map((r) => ({
                                      ...r,
                                      ticketId: ticket.id,
                                    })),
                                    { transaction },
                                  );
                                }
                                await transaction.commit();
                                // sendNotificationKafka(ticket);
                                sendNotification(ticket, ["R0","R1","R2"]);
                                let ticketNew = await getTicketById(ticket.id);
                                resolve({
                                  errCode: 0,
                                  errMessage: "Create a new ticket success",
                                  ticketNew: ticketNew.ticket,
                                });
                              } else {
                                await transaction.rollback(); // Rollback transaction nếu không tồn tại ticket
                                resolve({
                                  errCode: 3,
                                  errMessage: "Ticket is undefined.",
                                });
                              }
                            } catch (error) {
                              if (transaction) await transaction.rollback();
                              reject(error);
                            }
                        }

                        
                    }
                }
            }
            release();
        } catch (error) {
            release();
            reject(error);
        }
    })
}

// Payload từ app nhân viên:
// { timeType, date, phoneCustomer, nameCustomer, idStaff, numberPeople,
//   arrIdTable: [..], items: [{ menuId, size, quantity }] }
let createTicketByStaff = (dataTicket) => {
  return new Promise(async (resolve, reject) => {
    const release2 = await mutex.acquire();
    try {
      const numberPeople = parseInt(dataTicket && dataTicket.numberPeople, 10);

      if (
        !dataTicket ||
        !dataTicket.timeType ||
        !dataTicket.date ||
        !dataTicket.phoneCustomer ||
        !dataTicket.nameCustomer ||
        !numberPeople ||
        numberPeople <= 0 ||
        !dataTicket.idStaff ||
        !dataTicket.arrIdTable ||
        dataTicket.arrIdTable.length <= 0
      ) {
        resolve({
          errCode: 1,
          errMessage: "Missing inputs parameter !",
        });
      } else {
        let tableNotEmpty =
          await tableServices.getTableEmptyByScheduleToBooking({
            date: dataTicket.date,
            timeType: dataTicket.timeType,
          });

        let arrIdTableCheck = [];
        let arrGroupTable = [];
        for (let i = 0; i < dataTicket.arrIdTable.length; i++) {
          let idTableFind = await db.Table.findOne({
            where: {
              id: dataTicket.arrIdTable[i],
              status: true,
            },
          });
          if (idTableFind) {
            arrIdTableCheck.push(idTableFind);
            arrGroupTable.push(idTableFind.idGroup);
          }
        }

        let idStaffFind = await db.User.findOne({
          where: {
            id: dataTicket.idStaff,
            roleId: {
              [db.Sequelize.Op.or]: ["R0", "R1", "R2"],
            },
            status: true,
          },
        });

        if (
          !arrIdTableCheck ||
          arrIdTableCheck.length != dataTicket.arrIdTable.length ||
          !idStaffFind
        ) {
          resolve({
            errCode: 2,
            errMessage: "Không tìm ra Bàn, hoặc Nhân viên này",
          });
        } else {
          let hasCommonId = arrIdTableCheck.some((elementA) =>
            tableNotEmpty.some((elementB) => elementB.id === elementA.id),
          );
          if (hasCommonId) {
            resolve({
              errCode: 4,
              errMessage: "Bàn này đã được đặt, vui lòng chọn bàn khác",
            });
          } else {
            // Món ăn: server tự tra giá từ bảng Menus, không tin giá từ client.
            // Cho phép tạo vé không kèm món (khách gọi sau tại bàn).
            let order = { rows: [], total: 0 };
            if (dataTicket.items && dataTicket.items.length > 0) {
              // Khách đến quán, nhân viên gọi món tại quán => source 'ONSITE'
              order = await buildOrderItems(dataTicket.items, "ONSITE");
            }

            if (order.error) {
              resolve({
                errCode: 5,
                errMessage: "Món ăn không hợp lệ hoặc không còn",
                detail: order,
              });
            } else {
              let arrSchedule = await db.Schedule.findOne({
                where: {
                  date: new Date(dataTicket.date).setUTCHours(0, 0, 0, 0),
                  timeType: dataTicket.timeType,
                  idGroup: arrGroupTable,
                },
              });

              if (!arrSchedule) {
                resolve({
                  errCode: 2,
                  errMessage: "Không tìm thấy lịch của khung giờ này",
                });
              } else {
                let transaction;
                try {
                  transaction = await db.sequelize.transaction();

                  let ticket = await db.Ticket.create(
                    {
                      idSchedule: arrSchedule.id,
                      phoneCustomer: dataTicket.phoneCustomer,
                      nameCustomer: dataTicket.nameCustomer,
                      numberPeople: numberPeople,
                      bookingType: "A_LA_CARTE",
                      ticketType: "ONSITE",
                      idStaff: dataTicket.idStaff,
                      bill: 0, // bill = món đặt lúc booking (khách online)
                      priceOrder: order.total, // món gọi tại quán
                      // Vé đặt bàn: khách ăn xong mới thanh toán (nút "Pay now" ở
                      // DetailTicket). Vé buffet cũ thu tiền trước nên là true.
                      payStatus: true,
                      receiveStatus: false,
                    },
                    { transaction },
                  );

                  await ticket.addTables(dataTicket.arrIdTable, {
                    transaction,
                  });

                  if (order.rows.length > 0) {
                    await db.TicketDish.bulkCreate(
                      order.rows.map((r) => ({ ...r, ticketId: ticket.id })),
                      { transaction },
                    );
                  }

                  await transaction.commit();
                  sendNotification(ticket, ["R0", "R1"]);
                  let ticketNew = await getTicketById(ticket.id);
                  resolve({
                    errCode: 0,
                    errMessage: "Create a new ticket success",
                    ticketNew: ticketNew.ticket,
                  });
                } catch (error) {
                  if (transaction) await transaction.rollback();
                  reject(error);
                }
              }
            }
          }
        }
      }
      release2();
    } catch (error) {
      release2();
      reject(error);
    }
  });
};

let handleSenMail = async (dataTicket, ticket) => {
    try {
        const dateToMail = new Date(dataTicket.date);
        var day = dateToMail.getDate();
        var month = dateToMail.getMonth() + 1; // Lưu ý: Tháng bắt đầu từ 0 nên cần cộng thêm 1
        var year = dateToMail.getFullYear();

        // Định dạng lại ngày, tháng, năm theo định dạng mong muốn (dd/MM/YYYY)
        var formattedDate = (day < 10 ? '0' : '') + day + '/' + (month < 10 ? '0' : '') + month + '/' + year;


        let timeSlot = await db.Allcode.findOne({
            where: { keyMap: dataTicket.timeType },
            attributes: ['valueVi', 'valueEn']
        })

        // Chuỗi base64 của hình ảnh
        const base64Image = dataTicket.imageBill

        // Tạo buffer từ chuỗi base64
        const base64Data = base64Image.replace(/^data:image\/png;base64,/, '');

        const currentDate = new Date().getTime().toString();

        // Tạo tên tệp dựa trên ngày giờ hiện tại
        const fileName = `billImage_${currentDate}.jpg`;
        const filePath = `./imageBill/${fileName}`;

        // Ghi dữ liệu base64 vào tệp
        fs.writeFile(filePath, base64Data, 'base64', async (err) => {
            if (err) {
                console.error('Lỗi khi lưu ảnh:', err);
            } else {
                try {
                    await sendMailServices.handleSendMailSystemTicket({
                        formattedDate,
                        timeType: timeSlot.valueVi,
                        phoneCustomer: dataTicket.phoneCustomer,
                        nameCustomer: dataTicket.nameCustomer,
                        emailCustomer: dataTicket.email,
                        fileName,
                        filePath,
                        numberAdultBest: ticket.numberAdultBest,
                        numberKidBest: ticket.numberKidBest,
                        bill: ticket.bill,
                        redirectLink: buildUrlEmail(ticket.id, ticket.payToken),
                        redirectLinkCancle: buildUrlEmailCancle(ticket.id, ticket.payToken),
                    });
                    fs.unlink(filePath, (err) => {
                        if (err) {
                            console.error("Lỗi khi xóa file:", err);
                        }
                    });
                } catch (error) {
                    console.error('Lỗi khi gửi email:', error);
                }
            }
        });
    } catch (error) {
        console.error('Có lỗi xảy ra:', error);
    }
}

let verifyTicket = (data) => {
    return new Promise(async (resolve, reject) => {
        try {
            if (!data.ticketId || !data.payToken) {
                resolve({
                    errCode: 1,
                    errMessage: 'Missing inputs parameter'
                })
            } else {
                let ticket = await db.Ticket.findOne({
                    where: {
                        id: data.ticketId,
                        payToken: data.payToken,
                        payStatus: false
                    }
                })

                if (ticket) {
                    let transaction;
                    try {
                        transaction = await db.sequelize.transaction();
                        await db.Ticket.update(
                            { payStatus: true },
                            { where: { id: ticket.id } },
                            transaction
                        );


                        // FIRE RESPONSES
                        let schedule = await db.Schedule.findOne({
                            where: {
                                id: ticket.idSchedule
                            },
                            attributes: ['date', 'timeType']
                        })

                        let timeSlot = await db.Allcode.findOne({
                            where: { keyMap: schedule.timeType },
                            attributes: ['valueVi', 'valueEn']
                        })

                        let emailSent = await sendMailServices.handleMailResponses({
                            phoneCustomer: ticket.phoneCustomer,
                            nameCustomer: ticket.nameCustomer,
                            emailCustomer: ticket.emailCustomer,
                            timeType: timeSlot.valueVi,
                            numberAdultBest: ticket.numberAdultBest,
                            numberKidBest: ticket.numberKidBest,
                            bill: ticket.bill,
                            numberPeople: ticket.numberPeople,
                            date: moment(schedule.date).format('DD/MM/YYYY')
                        }, { transaction });

                        if (emailSent) {
                            await transaction.commit();
                            resolve({
                                errCode: 0,
                                errMessage: `Confirm`
                            });
                        } else {
                            await transaction.rollback();
                            resolve({
                                errCode: 3,
                                errMessage: `Failed to send email`
                            });
                        }

                    } catch (error) {
                        if (transaction) await transaction.rollback();
                        reject(error);
                    }
                } else {
                    resolve({
                        errCode: 2,
                        errMessage: `This ticket does not exist or has been claimed by another member`
                    });
                }
            }
        } catch (error) {
            reject(error);
        }
    })
}

let verifyTicketCancle = (data) => {
    return new Promise(async (resolve, reject) => {
        try {
            if (!data.ticketId || !data.payToken) {
                resolve({
                    errCode: 1,
                    errMessage: 'Missing inputs parameter'
                })
            } else {
                let ticket = await db.Ticket.findOne({
                    where: {
                        id: data.ticketId,
                        payToken: data.payToken,
                        payStatus: false
                    }
                })

                if (ticket) {
                    let transaction;
                    try {
                        transaction = await db.sequelize.transaction();
                        // Xóa các bản ghi liên quan từ bảng trung gian
                        await db.TicketTable.destroy({
                            where: { ticketId: ticket.id },
                            transaction
                        });

                        // Sau đó xóa Ticket
                        await db.Ticket.destroy({
                            where: { id: ticket.id },
                            transaction
                        });


                        // FIRE RESPONSES
                        let schedule = await db.Schedule.findOne({
                            where: {
                                id: ticket.idSchedule
                            },
                            attributes: ['date', 'timeType']
                        })

                        let timeSlot = await db.Allcode.findOne({
                            where: { keyMap: schedule.timeType },
                            attributes: ['valueVi', 'valueEn']
                        })

                        let emailSent = await sendMailServices.handleMailResponsesCancle({
                            phoneCustomer: ticket.phoneCustomer,
                            nameCustomer: ticket.nameCustomer,
                            emailCustomer: ticket.emailCustomer,
                            timeType: timeSlot.valueVi,
                            numberAdultBest: ticket.numberAdultBest,
                            numberKidBest: ticket.numberKidBest,
                            bill: ticket.bill,
                            numberPeople: ticket.numberPeople,
                            date: moment(schedule.date).format('DD/MM/YYYY')
                        }, { transaction });

                        if (emailSent) {
                            await transaction.commit();
                            resolve({
                                errCode: 0,
                                errMessage: `Cancle`
                            })
                        } else {
                            await transaction.rollback();
                            resolve({
                                errCode: 3,
                                errMessage: `Failed to cancle`
                            });
                        }

                    } catch (error) {
                        console.log(error);
                        // Rollback transaction nếu có lỗi
                        if (transaction) {
                            await transaction.rollback();
                        }
                        reject(error);
                    }
                } else {
                    resolve({
                        errCode: 2,
                        errMessage: `This ticket does not exist or has been claimed by another member`
                    });
                }
            }
        } catch (error) {
            reject(error);
        }
    })
}

let updateTicket = (dataTicket, infoUser) => {
    return new Promise(async (resolve, reject) => {
        try {
            const ticket = await db.Ticket.findOne({
                where: { id: dataTicket.id }
            })
            if (!ticket) {
                resolve({
                    errCode: 1,
                    errMessage: `Ticket not found`
                });
            } else {
                let check = false;
                // Lúc này có 3 type để sửa ( thông tin vé, trạng thái nhận vé, trạng thái thanh toán)
                if (dataTicket.date && dataTicket.timeType && dataTicket.arrIdTable && dataTicket.arrIdTable.length > 0
                    && typeof dataTicket.payStatus === 'undefined'
                    && typeof dataTicket.receiveStatus === 'undefined') {
                    if (infoUser.roleId === 'R0') {
                        check = await updateInfo(dataTicket); // sửa info ticket
                    } else {
                        resolve({
                            errCode: 3,
                            errMessage: `You don't permission to access this resource ...`
                        });
                    }
                } else if (!dataTicket.receiveStatus && typeof dataTicket.payStatus === 'undefined') {
                    check = await updateReceive(dataTicket); // sửa trạng thái nhận vé
                }
                // else if (!dataTicket.payStatus && typeof dataTicket.receiveStatus === 'undefined') {
                // }
                else {
                    check = false;
                }

                if (check) {
                    resolve({
                        errCode: 0,
                        errMessage: `Update success`
                    });
                } else {
                    resolve({
                        errCode: 2,
                        errMessage: `Update failed`
                    });
                }
            }
        } catch (error) {
            reject(error);
        }
    })
}


let updateInfo = async (dataTicket) => {
    try {
        let arrGroupTable = [];
        for (let i = 0; i < dataTicket.arrIdTable.length; i++) {
            let idTableFind = await db.Table.findOne({
                where: {
                    id: dataTicket.arrIdTable[i],
                    status: true
                }
            });
            if (idTableFind) {
                arrGroupTable.push(idTableFind.idGroup);
            }
        }


        let arrSchedule = await db.Schedule.findOne({
            where: {
                date: new Date(dataTicket.date),
                timeType: dataTicket.timeType,
                idGroup: arrGroupTable
            }
        })

        let transaction;
        try {
            // Bắt đầu transaction
            transaction = await db.sequelize.transaction();

            // Xóa các bản ghi liên quan từ bảng trung gian
            await db.TicketTable.destroy({
                where: { ticketId: dataTicket.id },
                transaction
            })
            // Sửa lại thông tin vé
            const [rowCount, [updatedTicket]] = await db.Ticket.update(
                { idSchedule: arrSchedule.id, },
                {
                    where: {
                        id: dataTicket.id,
                    },
                    returning: true, // Để nhận lại dòng được cập nhật
                    transaction
                }
            );

            // Liên kết Ticket với các bản ghi Table thông qua mô hình trung gian TicketTable
            if (updatedTicket) {
                for (let j = 0; j < dataTicket.arrIdTable.length; j++) {
                    await db.TicketTable.create({
                        ticketId: dataTicket.id,
                        tableId: dataTicket.arrIdTable[j]
                    }, { transaction });
                }
                // Commit transaction
                await transaction.commit();

                return true;
            } else {
                // Rollback transaction nếu có lỗi
                await transaction.rollback();
                return false;
            }

        } catch (error) {
            console.log(error);
            // Rollback transaction nếu có lỗi
            if (transaction) {
                await transaction.rollback();
            }

            return false;
        }
    } catch (error) {
        console.log(error)
        return false;
    }
}

let updateReceive = async (dataTicket) => {
    try {
        let updateTicket = await db.Ticket.update({
            receiveStatus: true
        }, {
            where: { id: dataTicket.id }
        });

        if (!updateTicket) {
            return false;
        } else {
            return true;
        }

    } catch (error) {
        console.log(error);
        return false;
    }
}

let updatePayStatus = async (dataTicket) => {
    return new Promise(async (resolve, reject) => {
        try {
            let updateTicket = await db.Ticket.update({
                payStatus: true
            }, {
                where: { id: dataTicket.id }
            });

            if (updateTicket) {
                resolve({
                    errCode: 0,
                    errMessage: `Update Success`
                });
            } else {
                resolve({
                    errCode: 1,
                    errMessage: `Ticket not found`
                });
            }

        } catch (error) {
            console.log(error);
            reject(error);
        }
    });
}

let updateActive = async (dataTicket) => {
    return new Promise(async (resolve, reject) => {
        try {
            let updateTicket = await db.Ticket.update({
                payToken: null
            }, {
                where: { id: dataTicket.id }
            });

            if (updateTicket) {
                resolve({
                    errCode: 0,
                    errMessage: `Update Success`
                });
            } else {
                resolve({
                    errCode: 1,
                    errMessage: `Ticket not found`
                });
            }

        } catch (error) {
            console.log(error);
            reject(error);
        }
    });
}

// (staff gọi thêm món)
let updateTicketOrder = (dataTicket, arrOrder) => {
  return new Promise(async (resolve, reject) => {
    let transaction;
    try {
      const ticket = await db.Ticket.findOne({ where: { id: dataTicket.id } });
      if (!ticket){
        return resolve({ errCode: 1, errMessage: "Ticket not found" });
      }

      const order = await buildOrderItems(arrOrder, "ONSITE"); // arrOrder: [{menuId,size,quantity}]
      if (order.error){
        return resolve({
          errCode: 2,
          errMessage: "Invalid dishes",
          detail: order,
        });
      }
      transaction = await db.sequelize.transaction();
      await db.TicketDish.bulkCreate(
        order.rows.map((r) => ({ ...r, ticketId: ticket.id })),
        { transaction },
      );
      await ticket.increment("priceOrder", { by: order.total, transaction });
      await transaction.commit();
      resolve({ errCode: 0, errMessage: "Update the dish success" });
    } catch (error) {
      if (transaction) await transaction.rollback();
      reject(error);
    }
  });
};

let deleteTicket = (idTicket) => {
    return new Promise(async (resolve, reject) => {
        try {
            if (!idTicket) {
                resolve({
                    errCode: 1,
                    errMessage: 'Missing inputs parameter !'
                })
            } else {
                let ticket = await db.Ticket.findOne({
                    where: {
                        id: idTicket,
                    }
                })

                if (!ticket) {
                    resolve({
                        errCode: 2,
                        errMessage: `The ticket isn't exit!`
                    })
                } else {
                    let transaction;
                    try {
                        transaction = await db.sequelize.transaction();
                        // Xóa các bản ghi liên quan từ bảng trung gian
                        await db.TicketTable.destroy({
                            where: { ticketId: idTicket },
                            transaction
                        });

                        // Sau đó xóa Ticket
                        await db.Ticket.destroy({
                            where: { id: idTicket },
                            transaction
                        });

                        await transaction.commit();
                        resolve({
                            errCode: 0,
                            errMessage: `Delete ticket success`
                        })

                    } catch (error) {
                        console.log(error);
                        // Rollback transaction nếu có lỗi
                        if (transaction) {
                            await transaction.rollback();
                        }
                        reject(error);
                    }
                }
            }
        } catch (error) {
            reject(error);
        }
    })
}

let sendThanksMail = (arrEmail) => {
    return new Promise(async (resolve, reject) => {
        try {
            let emailSent = await sendMailServices.handleSendThanksMail(arrEmail);
            if (emailSent) {
                resolve({
                    errCode: 0,
                    errMessage: `Send Mail Success`
                });
            } else {
                resolve({
                    errCode: 1,
                    errMessage: `Failed to send email`
                });
            }
        } catch (error) {
            reject(error);
        }
    })
}



//   getDataCToChart()                 -> doanh thu theo THÁNG của năm hiện tại
//   getDataCToChart(2026)             -> doanh thu theo THÁNG của năm 2026
//   getDataCToChart(2026, 11)         -> doanh thu theo NGÀY của tháng 11/2026
// (inputYear vẫn nhận cả ngày/timestamp như bản cũ)
//
// Mỗi dòng kết quả = 1 tháng (hoặc 1 ngày khi có inputMonth, thêm cột `day`):
//   total_price    : tổng doanh thu            (giữ nguyên tên cũ -> không làm hỏng chỗ khác đang dùng)
//   customer_price : doanh thu vé KHÁCH tự đặt trên app   (emailCustomer IS NOT NULL, "E-Ticket")
//   staff_price    : doanh thu vé NHÂN VIÊN tạo tại quán (emailCustomer IS NULL,     "T-Ticket")
// Cùng quy ước phân loại với getSummaryTicket. Chỉ tính vé đã thanh toán (payStatus = true).
let getDataCToChart = (inputYear, inputMonth) => {
    return new Promise(async (resolve, reject) => {
        try {
            let currentYear = new Date().getFullYear();
            if (inputYear) {
                const y = Number(inputYear);
                // 2026 (số năm) hoặc ngày/timestamp như cách gọi cũ
                currentYear = Number.isInteger(y) && y >= 1970 && y <= 9999
                    ? y
                    : new Date(inputYear).getFullYear();
            }

            const byDay = inputMonth !== undefined && inputMonth !== null && inputMonth !== '';
            const currentMonth = Number(inputMonth);
            if (byDay && !(Number.isInteger(currentMonth) && currentMonth >= 1 && currentMonth <= 12)) {
                throw new Error('Invalid month');
            }

            // Doanh thu 1 vé = món đặt lúc booking (bill) + món gọi thêm tại quán (priceOrder).
            // COALESCE để vé cũ có priceOrder NULL không làm cả tổng thành NULL.
            const REVENUE = 'COALESCE("bill", 0) + COALESCE("priceOrder", 0)';
            const MONTH = db.Sequelize.fn('EXTRACT', db.Sequelize.literal('MONTH FROM "createdAt"'));
            const YEAR = db.Sequelize.fn('EXTRACT', db.Sequelize.literal('YEAR FROM "createdAt"'));
            const DAY = db.Sequelize.fn('EXTRACT', db.Sequelize.literal('DAY FROM "createdAt"'));

            const attributes = [[MONTH, 'month'], [YEAR, 'year']];
            if (byDay) attributes.push([DAY, 'day']);
            attributes.push(
                [db.Sequelize.literal(`SUM(${REVENUE})`), 'total_price'],
                [
                    db.Sequelize.literal(
                        `SUM(CASE WHEN "emailCustomer" IS NOT NULL THEN ${REVENUE} ELSE 0 END)`
                    ),
                    'customer_price',
                ],
                [
                    db.Sequelize.literal(
                        `SUM(CASE WHEN "emailCustomer" IS NULL THEN ${REVENUE} ELSE 0 END)`
                    ),
                    'staff_price',
                ],
            );

            const conditions = [
                db.Sequelize.literal('EXTRACT(YEAR FROM "createdAt") =  :currentYear'),
            ];
            if (byDay) {
                conditions.push(db.Sequelize.literal('EXTRACT(MONTH FROM "createdAt") = :currentMonth'));
            }

            const results = await db.Ticket.findAll({
                attributes,
                where: {
                    payStatus: true,
                    [db.Sequelize.Op.and]: conditions,
                },
                group: byDay ? [DAY, MONTH, YEAR] : [MONTH, YEAR],
                order: [[byDay ? DAY : MONTH, 'ASC']],
                replacements: { currentYear, currentMonth: byDay ? currentMonth : 0 },
                raw: true,
                nest: true,
            });
            resolve(results);
        } catch (error) {
            console.error('Error:', error);
            reject(error);
        }
    });
}

module.exports = {
  createTicketByStaff,
  createTicketByCustomer,
  verifyTicket,
  verifyTicketCancle,
  getAllTicket,
  getSummaryTicket,
  deleteTicket,
  updateTicket,
  updateTicketOrder,
  updateActive,
  updatePayStatus,
  sendThanksMail,
  getDataCToChart,
  getTicketById,
  getCustomerTicket,
  buildOrderItems,
};