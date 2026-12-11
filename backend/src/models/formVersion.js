export default (sequelize, DataTypes) => {
  const FormVersion = sequelize.define(
    'FormVersion',
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      uuid: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      form_id: { type: DataTypes.CHAR(36), allowNull: false },
      version_number: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      status: { type: DataTypes.ENUM('draft', 'published', 'archived'), allowNull: false, defaultValue: 'draft' },
      definition: { type: DataTypes.JSON, allowNull: false },
      checksum: { type: DataTypes.STRING(128), allowNull: true },
      published_at: { type: DataTypes.DATE, allowNull: true },
      created_by: { type: DataTypes.CHAR(36), allowNull: false },
    },
    { tableName: 'form_versions', underscored: true },
  );

  FormVersion.associate = (models) => {
    FormVersion.belongsTo(models.Form, { foreignKey: 'form_id', as: 'form' });
    FormVersion.belongsTo(models.User, { foreignKey: 'created_by', as: 'creator' });
    FormVersion.hasMany(models.Submission, { foreignKey: 'form_version_id', as: 'submissions' });
  };

  return FormVersion;
};
