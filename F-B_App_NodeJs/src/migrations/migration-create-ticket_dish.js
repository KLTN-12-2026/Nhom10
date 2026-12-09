"use strict";
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("TicketDishes", {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      ticketId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "Tickets", key: "id" },
        onDelete: "CASCADE",
      },
      menuId: { type: Sequelize.INTEGER, allowNull: true }, // món có thể bị xóa sau này
      dishName: { type: Sequelize.STRING, allowNull: false },
      size: { type: Sequelize.STRING, allowNull: true },
      unitPrice: { type: Sequelize.INTEGER, allowNull: false },
      quantity: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
      note: { type: Sequelize.STRING, allowNull: true },
      source: {
        type: Sequelize.STRING,
        allowNull: false,
        defaultValue: "ONLINE",
      },
      createdAt: { allowNull: false, type: Sequelize.DATE },
      updatedAt: { allowNull: false, type: Sequelize.DATE },
    });
    await queryInterface.addIndex("TicketDishes", ["ticketId"]);

    await queryInterface.addColumn("Tickets", "bookingType", {
      type: Sequelize.STRING,
      allowNull: false,
      defaultValue: "BUFFET",
    });
    await queryInterface.sequelize.query(
      `UPDATE "Tickets" SET "bill" = 0 WHERE "bill" IS NULL`,
    );
    await queryInterface.sequelize.query(
      `UPDATE "Tickets" SET "priceOrder" = 0 WHERE "priceOrder" IS NULL`,
    );
    await queryInterface.changeColumn("Tickets", "priceOrder", {
      type: Sequelize.INTEGER,
      defaultValue: 0,
    });
    await queryInterface.changeColumn("Tickets", "bill", {
      type: Sequelize.INTEGER,
      defaultValue: 0,
    });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn("Tickets", "bookingType");
    await queryInterface.dropTable("TicketDishes");
  },
};
