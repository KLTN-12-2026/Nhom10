"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class TicketDish extends Model {
    static associate(models) {
      TicketDish.belongsTo(models.Ticket, {
        foreignKey: "ticketId",
        as: "ticketData",
      });
      TicketDish.belongsTo(models.Menu, {
        foreignKey: "menuId",
        as: "menuData",
      });
    }
  }
  TicketDish.init(
    {
      ticketId: DataTypes.INTEGER,
      menuId: DataTypes.INTEGER,
      dishName: DataTypes.STRING,
      size: DataTypes.STRING,
      unitPrice: DataTypes.INTEGER,
      quantity: DataTypes.INTEGER,
      note: DataTypes.STRING,
      source: DataTypes.STRING,
    },
    { sequelize, modelName: "TicketDish" },
  );
  return TicketDish;
};
