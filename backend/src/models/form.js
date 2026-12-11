export default (sequelize, DataTypes) => {
  const Form = sequelize.define(
    'Form',
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      uuid: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      project_id: { type: DataTypes.CHAR(36), allowNull: false },
      created_by: { type: DataTypes.CHAR(36), allowNull: false },
      title: { type: DataTypes.STRING(255), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: true },
      status: { type: DataTypes.ENUM('draft', 'published', 'archived'), allowNull: false, defaultValue: 'draft' },
      latest_version_id: { type: DataTypes.CHAR(36), allowNull: true },
      published_version_id: { type: DataTypes.CHAR(36), allowNull: true },
    },
    { tableName: 'forms', underscored: true },
  );

  Form.associate = (models) => {
    Form.belongsTo(models.Project, { foreignKey: 'project_id', as: 'project' });
    Form.belongsTo(models.User, { foreignKey: 'created_by', as: 'creator' });
    Form.hasMany(models.FormVersion, { foreignKey: 'form_id', as: 'versions' });
    Form.belongsTo(models.FormVersion, { foreignKey: 'latest_version_id', as: 'latestVersion' });
    Form.belongsTo(models.FormVersion, { foreignKey: 'published_version_id', as: 'publishedVersion' });
    Form.hasMany(models.Submission, { foreignKey: 'form_id', as: 'submissions' });
  };

  return Form;
};
