export default (sequelize, DataTypes) => {
  const SyncLog = sequelize.define(
    'SyncLog',
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      user_id: { type: DataTypes.CHAR(36), allowNull: true },
      device_id: { type: DataTypes.CHAR(36), allowNull: true },
      direction: { type: DataTypes.ENUM('push', 'pull'), allowNull: false },
      status: { type: DataTypes.ENUM('success', 'partial', 'failed'), allowNull: false },
      summary: { type: DataTypes.JSON, allowNull: true },
      error_message: { type: DataTypes.TEXT, allowNull: true },
      started_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      finished_at: { type: DataTypes.DATE, allowNull: true },
    },
    { tableName: 'sync_logs', underscored: true },
  );

  SyncLog.associate = (models) => {
    SyncLog.belongsTo(models.User, { foreignKey: 'user_id', as: 'user' });
    SyncLog.belongsTo(models.Device, { foreignKey: 'device_id', as: 'device' });
  };

  return SyncLog;
};
