import { DataTypes, Model, NonAttribute, Optional } from 'sequelize';
import sequelize from '../config/database';
import type { ChangeSnapshot, ReleaseAction, ReleaseSource } from '../types';
import Site from './site.model';
import User from './user.model';

interface ReleaseAttributes {
  id: string;
  siteId: string;
  changeId: string;
  actorUserId: string | null;
  source: ReleaseSource;
  action: ReleaseAction;
  changeName: string;
  before: ChangeSnapshot | null;
  after: ChangeSnapshot | null;
  note: string | null;
  createdAt: Date;
}

interface ReleaseCreationAttribute
  extends Optional<
    ReleaseAttributes,
    'id' | 'actorUserId' | 'before' | 'after' | 'note' | 'createdAt'
  > {}

class Release
  extends Model<ReleaseAttributes, ReleaseCreationAttribute>
  implements ReleaseAttributes
{
  declare id: string;
  declare siteId: string;
  declare changeId: string;
  declare actorUserId: string | null;
  declare source: ReleaseSource;
  declare action: ReleaseAction;
  declare changeName: string;
  declare before: ChangeSnapshot | null;
  declare after: ChangeSnapshot | null;
  declare note: string | null;

  declare site?: NonAttribute<Site>;
  declare actor?: NonAttribute<User | null>;

  declare readonly createdAt: Date;

  static associate(models: any) {
    Release.belongsTo(Site, { foreignKey: 'siteId', as: 'site' });
    Release.belongsTo(User, { foreignKey: 'actorUserId', as: 'actor' });
    Site.hasMany(Release, {
      foreignKey: 'siteId',
      as: 'releases',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });
  }
}

Release.init(
  {
    id: {
      type: DataTypes.UUID,
      allowNull: false,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    siteId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'sites', key: 'id' },
      onDelete: 'CASCADE',
    },
    changeId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    actorUserId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onDelete: 'SET NULL',
    },
    source: {
      type: DataTypes.ENUM('dashboard', 'editor'),
      allowNull: false,
    },
    action: {
      type: DataTypes.ENUM('created', 'edited', 'paused', 'resumed', 'rolled_out', 'restored', 'deleted'),
      allowNull: false,
    },
    changeName: {
      type: DataTypes.STRING(160),
      allowNull: false,
    },
    before: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    after: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    note: {
      type: DataTypes.STRING(200),
      allowNull: true,
    },
    createdAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'Release',
    tableName: 'releases',
    timestamps: true,
    updatedAt: false,
  }
);

export { Release };
export default Release;
