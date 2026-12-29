// Hand-picked outfits from the design, saved along with the sample clothes.
import type { SampleId } from './sample-garments';

const pick = (...ids: SampleId[]) => ids.map((id) => ({ id }));

export const SAMPLE_SAVED_OUTFITS = [
  pick('white-sneakers', 'navy-jeans', 'oxford-shirt', 'grey-coat'),
  pick('black-shoes', 'black-dress'),
  pick('black-shoes', 'black-trousers', 'burgundy-sweater'),
  pick('white-sneakers', 'green-dress'),
];
