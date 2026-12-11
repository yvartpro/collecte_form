export default (sequelize, DataTypes) => {
  const ProjectMember = sequelize.define(
    'ProjectMember',
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      project_id: { type: DataTypes.CHAR(36), allowNull: false },
      user_id: { type: DataTypes.CHAR(36), allowNull: false },
      role: { type: DataTypes.ENUM('manager', 'researcher', 'investigator'), allowNull: false, defaultValue: 'investigator' },
      assigned_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    },
    { tableName: 'project_members', underscored: true },
  );

  ProjectMember.associate = (models) => {
    ProjectMember.belongsTo(models.Project, { foreignKey: 'project_id', as: 'project' });
    ProjectMember.belongsTo(models.User, { foreignKey: 'user_id', as: 'user' });
  };

  return ProjectMember;
};
