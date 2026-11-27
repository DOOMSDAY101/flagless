import { DataTypes, Model, NonAttribute, Optional } from 'sequelize';
import sequelize from '../config/database';
import User from './user.model';
import Change from './change.model';

interface SiteAttributes {
  id: string;
  userId: string;
  name: string;
  url: string;
  siteKey: string;
  verifiedAt: Date | null;
  lastSeenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface SiteCreationAttribute
  extends Optional<
    SiteAttributes,
    'id' | 'verifiedAt' | 'lastSeenAt' | 'createdAt' | 'updatedAt'
  > { }

class Site
  extends Model<SiteAttributes, SiteCreationAttribute>
  implements SiteAttributes {
  declare id: string;
  declare userId: string;
  declare name: string;
  declare url: string;
  declare siteKey: string;
  declare verifiedAt: Date | null;
  declare lastSeenAt: Date | null;

  declare user?: NonAttribute<User>;
  declare changes?: NonAttribute<Change[]>;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;

  static associate(models: any) {
    Site.belongsTo(User, {
      foreignKey: 'userId',
      as: 'user',
    });
    Site.hasMany(Change, {
      foreignKey: 'siteId',
      as: 'changes',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });
  }
}

Site.init(
  {
    id: {
      type: DataTypes.UUID,
      allowNull: false,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    url: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    siteKey: {
      type: DataTypes.STRING(32),
      allowNull: false,
      unique: true,
    },
    verifiedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    lastSeenAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'Site',
    tableName: 'sites',
    timestamps: true,
  }
);

export { Site };
export default Site;
