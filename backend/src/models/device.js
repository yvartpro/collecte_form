export default (sequelize, DataTypes) => {
  const Device = sequelize.define(
    'Device',
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      uuid: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      user_id: { type: DataTypes.CHAR(36), allowNull: true },
      label: { type: DataTypes.STRING(200), allowNull: true },
      platform: { type: DataTypes.STRING(100), allowNull: true },
      last_seen_at: { type: DataTypes.DATE, allowNull: true },
      metadata: { type: DataTypes.JSON, allowNull: true },
    },
    { tableName: 'devices', underscored: true },
  );

  Device.associate = (models) => {
    Device.belongsTo(models.User, { foreignKey: 'user_id', as: 'user' });
    Device.hasMany(models.Submission, { foreignKey: 'device_id', as: 'submissions' });
  };

  return Device;
};
