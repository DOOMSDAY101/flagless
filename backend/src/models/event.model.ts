import { DataTypes, Model, NonAttribute, Optional } from 'sequelize';
import sequelize from '../config/database';
import type { EventType, Variant } from '../types';
import Change from './change.model';

// exposure = a visitor saw a version, goal = that visitor hit the win condition.
// One row per (change, visitor, type), so repeat visits are not double counted.
interface EventAttributes {
  id: string;
  changeId: string;
  siteId: string;
  visitorId: string;
  variant: Variant;
  type: EventType;
  createdAt: Date;
  updatedAt: Date;
}

interface EventCreationAttribute
  extends Optional<EventAttributes, 'id' | 'createdAt' | 'updatedAt'> { }

class Event
  extends Model<EventAttributes, EventCreationAttribute>
  implements EventAttributes {
  declare id: string;
  declare changeId: string;
  declare siteId: string;
  declare visitorId: string;
  declare variant: Variant;
  declare type: EventType;

  declare change?: NonAttribute<Change>;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;

  static associate(models: any) {
    Event.belongsTo(Change, {
      foreignKey: 'changeId',
      as: 'change',
    });
  }
}

Event.init(
  {
    id: {
      type: DataTypes.UUID,
      allowNull: false,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    changeId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    siteId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    visitorId: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    variant: {
      type: DataTypes.ENUM('A', 'B'),
      allowNull: false,
    },
    type: {
      type: DataTypes.ENUM('exposure', 'goal'),
      allowNull: false,
    },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'Event',
    tableName: 'events',
    timestamps: true,
    indexes: [
      { unique: true, fields: ['changeId', 'visitorId', 'type'] },
      { fields: ['siteId'] },
    ],
  }
);

export { Event };
export default Event;
