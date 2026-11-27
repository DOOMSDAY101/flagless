import { DataTypes, Model, NonAttribute, Optional } from 'sequelize';
import sequelize from '../config/database';
import Site from './site.model';

interface UserAttributes {
  id: string;
  email: string;
  passwordHash: string;
  name: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface UserCreationAttribute
  extends Optional<UserAttributes, 'id' | 'name' | 'createdAt' | 'updatedAt'> { }

class User
  extends Model<UserAttributes, UserCreationAttribute>
  implements UserAttributes {
  declare id: string;
  declare email: string;
  declare passwordHash: string;
  declare name: string | null;

  declare sites?: NonAttribute<Site[]>;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;

  static associate(models: any) {
    User.hasMany(Site, {
      foreignKey: 'userId',
      as: 'sites',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });
  }
}

User.init(
  {
    id: {
      type: DataTypes.UUID,
      allowNull: false,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
    },
    passwordHash: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'User',
    tableName: 'users',
    timestamps: true,
  }
);

export { User };
export default User;
