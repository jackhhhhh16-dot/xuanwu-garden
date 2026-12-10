import {createGardenStore} from './garden-store.mjs';
import {setupGarden} from './garden.mjs';
import {setupPet} from './pet.mjs';
const store=createGardenStore();
setupGarden(store);setupPet(store);
