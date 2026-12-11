export default (sequelize, DataTypes) => {
  const Submission = sequelize.define(
    'Submission',
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      client_submission_id: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      project_id: { type: DataTypes.CHAR(36), allowNull: false },
      form_id: { type: DataTypes.CHAR(36), allowNull: false },
      form_version_id: { type: DataTypes.CHAR(36), allowNull: false },
      submitted_by: { type: DataTypes.CHAR(36), allowNull: false },
      device_id: { type: DataTypes.CHAR(36), allowNull: true },
      answers: { type: DataTypes.JSON, allowNull: false },
      status: { type: DataTypes.ENUM('draft', 'submitted', 'validated', 'rejected'), allowNull: false, defaultValue: 'submitted' },
      collected_at: { type: DataTypes.DATE, allowNull: true },
      submitted_at: { type: DataTypes.DATE, allowNull: true },
      synced_at: { type: DataTypes.DATE, allowNull: true },
    },
    { tableName: 'submissions', underscored: true },
  );

  Submission.associate = (models) => {
    Submission.belongsTo(models.Project, { foreignKey: 'project_id', as: 'project' });
    Submission.belongsTo(models.Form, { foreignKey: 'form_id', as: 'form' });
    Submission.belongsTo(models.FormVersion, { foreignKey: 'form_version_id', as: 'formVersion' });
    Submission.belongsTo(models.User, { foreignKey: 'submitted_by', as: 'submitter' });
    Submission.belongsTo(models.Device, { foreignKey: 'device_id', as: 'device' });
  };

  return Submission;
};
