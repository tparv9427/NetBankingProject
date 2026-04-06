import { Sequelize } from 'sequelize';
import path from 'path';

const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: path.resolve(__dirname, '..', 'banking.sqlite'),
  logging: false,
  define: {
    underscored: true,
    freezeTableName: true,
    timestamps: true,
  },
});

export default sequelize;
