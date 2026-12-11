import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import Sequelize from 'sequelize';
import sequelize from '../database/sequelize.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = {};

// Auto-load model files in this directory (excluding index.js).
// Each model file must default-export a function (sequelize, DataTypes) => Model.
const files = fs
  .readdirSync(__dirname)
  .filter((file) => file !== 'index.js' && file.endsWith('.js'));

for (const file of files) {
  const modulePath = pathToFileURL(path.join(__dirname, file)).href;
  const mod = await import(modulePath);
  if (typeof mod.default === 'function') {
    const model = mod.default(sequelize, Sequelize.DataTypes);
    db[model.name] = model;
  }
}

Object.keys(db).forEach((modelName) => {
  if (typeof db[modelName].associate === 'function') {
    db[modelName].associate(db);
  }
});

db.sequelize = sequelize;
db.Sequelize = Sequelize;

export default db;
