import User from '../models/user.model';
import Site from '../models/site.model';
import Change from '../models/change.model';
import Event from '../models/event.model';
import Release from '../models/release.model';

//this file is used to associate models together.

const models = {
  User,
  Site,
  Change,
  Event,
  Release,
};

Object.values(models).forEach((model) => {
  if (isAssociable(model)) {
    model.associate(models);
  }
});

function isAssociable<T>(
  model: any
): model is { associate: (models: T) => void } {
  return typeof model.associate === 'function';
}
