import env from './env.js';

// Sequelize CLI (CJS context) expects a plain config object per environment.
// This file is ESM; sequelize-cli can load it via --config when using ESM-compatible setups,
// but we also provide a .sequelizerc pointing to a CJS bridge for CLI usage.
const common = {
  username: env.db.user,
  password: env.db.password,
  database: env.db.name,
  host: env.db.host,
  port: env.db.port,
  dialect: 'mysql',
  logging: env.nodeEnv === 'development' ? console.log : false,
  define: {
    underscored: true,
    timestamps: true,
  },
  timezone: '+00:00',
};

export default {
  development: common,
  test: {
    ...common,
    database: process.env.DB_NAME_TEST || `${env.db.name}_test`,
    logging: false,
  },
  production: {
    ...common,
    logging: false,
  },
};
