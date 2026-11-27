import { DataTypes, Model, NonAttribute, Optional } from 'sequelize';
import sequelize from '../config/database';
import type {
  ActionOptions,
  Audience,
  ChangeAction,
  ChangeKind,
  ChangeStatus,
  Variant,
} from '../types';
import Site from './site.model';
import Event from './event.model';

// One Change = one thing a user wants to control on their site.
// It maps to exactly one Flagsmith feature (a flag).
interface ChangeAttributes {
  id: string;
  siteId: string;
  name: string;
  kind: ChangeKind;
  action: ChangeAction;
  target: string | null;
  value: string | null;
  options: ActionOptions;
  audience: Audience;
  splitPercent: number;
  goalSelector: string | null;
  fallbackText: string | null;
  status: ChangeStatus;
  winner: Variant | null;
  flagsmithFeatureId: number | null;
  flagsmithOptionId: number | null;
  flagsmithFeatureName: string | null;
  flagsmithSegmentId: number | null;
  flagsmithExperimentId: number | null;
  syncError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface ChangeCreationAttribute
  extends Optional<
    ChangeAttributes,
    | 'id'
    | 'target'
    | 'value'
    | 'options'
    | 'audience'
    | 'splitPercent'
    | 'goalSelector'
    | 'fallbackText'
    | 'status'
    | 'winner'
    | 'flagsmithFeatureId'
    | 'flagsmithOptionId'
    | 'flagsmithFeatureName'
    | 'flagsmithSegmentId'
    | 'flagsmithExperimentId'
    | 'syncError'
    | 'createdAt'
    | 'updatedAt'
  > { }

class Change
  extends Model<ChangeAttributes, ChangeCreationAttribute>
  implements ChangeAttributes {
  declare id: string;
  declare siteId: string;
  declare name: string;
  declare kind: ChangeKind;
  declare action: ChangeAction;
  declare target: string | null;
  declare value: string | null;
  declare options: ActionOptions;
  declare audience: Audience;
  declare splitPercent: number;
  declare goalSelector: string | null;
  declare fallbackText: string | null;
  declare status: ChangeStatus;
  declare winner: Variant | null;
  declare flagsmithFeatureId: number | null;
  declare flagsmithOptionId: number | null;
  declare flagsmithFeatureName: string | null;
  declare flagsmithSegmentId: number | null;
  declare flagsmithExperimentId: number | null;
  declare syncError: string | null;

  declare site?: NonAttribute<Site>;
  declare events?: NonAttribute<Event[]>;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;

  static associate(models: any) {
    Change.belongsTo(Site, {
      foreignKey: 'siteId',
      as: 'site',
    });
    Change.hasMany(Event, {
      foreignKey: 'changeId',
      as: 'events',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });
  }
}

Change.init(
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
    },
    name: {
      type: DataTypes.STRING(160),
      allowNull: false,
    },
    kind: {
      type: DataTypes.ENUM('everyone', 'test', 'audience'),
      allowNull: false,
    },
    action: {
      type: DataTypes.ENUM('text', 'color', 'hide', 'show', 'banner'),
      allowNull: false,
    },
    target: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    value: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    options: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
    audience: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
    splitPercent: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 50,
    },
    goalSelector: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    fallbackText: {
      type: DataTypes.STRING(200),
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('running', 'paused', 'completed'),
      allowNull: false,
      defaultValue: 'running',
    },
    winner: {
      type: DataTypes.ENUM('A', 'B'),
      allowNull: true,
    },
    flagsmithFeatureId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    flagsmithOptionId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    flagsmithFeatureName: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    flagsmithSegmentId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    flagsmithExperimentId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    syncError: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'Change',
    tableName: 'changes',
    timestamps: true,
  }
);

export { Change };
export default Change;
