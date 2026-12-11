export default (sequelize, DataTypes) => {
  const ProjectFormAssignment = sequelize.define(
    'ProjectFormAssignment',
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      project_id: { type: DataTypes.CHAR(36), allowNull: false },
      form_id: { type: DataTypes.CHAR(36), allowNull: false },
      user_id: { type: DataTypes.CHAR(36), allowNull: false },
      assigned_by: { type: DataTypes.CHAR(36), allowNull: true },
    },
    { tableName: 'project_form_assignments', underscored: true },
  );

  ProjectFormAssignment.associate = (models) => {
    ProjectFormAssignment.belongsTo(models.Project, { foreignKey: 'project_id', as: 'project' });
    ProjectFormAssignment.belongsTo(models.Form, { foreignKey: 'form_id', as: 'form' });
    ProjectFormAssignment.belongsTo(models.User, { foreignKey: 'user_id', as: 'assignee' });
    ProjectFormAssignment.belongsTo(models.User, { foreignKey: 'assigned_by', as: 'assigner' });
  };

  return ProjectFormAssignment;
};
