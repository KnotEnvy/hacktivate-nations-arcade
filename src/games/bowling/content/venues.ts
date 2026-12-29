// Six houses, one look each: paint, carpet and lane timber.

export type VenueId = 'house' | 'maple' | 'atomic' | 'starlite' | 'sunset' | 'reading' | 'velvet';

export interface Venue {
  name: string;
  /** Back wall, darkest. */
  wall: string;
  /** The racing stripes and sunburst rays, warm to cool. */
  stripes: [string, string, string, string];
  cream: string;
  carpet: string;
  carpetMotif: [string, string];
  /** Lane timber: two board tones and the darker inlay. */
  wood: [string, string, string];
  trim: string;
  /** Glow of the pin deck lights. */
  lamp: string;
  cosmic?: boolean;
}

export const VENUES: Record<VenueId, Venue> = {
  house: {
    name: 'Retro Strike Lanes', wall: '#2a1710', stripes: ['#f4b63b', '#ee7b25', '#d2442c', '#8a2f22'], cream: '#f6e6c4',
    carpet: '#3b2318', carpetMotif: ['#d2642a', '#e8a93c'], wood: ['#e3b06a', '#d89f57', '#8d5426'], trim: '#e8a93c', lamp: '#ffdf9a',
  },
  maple: {
    name: 'Maple Rec Center', wall: '#3a2313', stripes: ['#d9b44a', '#a8a53a', '#7d8a35', '#5a4a1f'], cream: '#f1e4bf',
    carpet: '#3e3a1a', carpetMotif: ['#a8a53a', '#c97a2b'], wood: ['#dca862', '#cf9750', '#7f4a20'], trim: '#c9a13b', lamp: '#ffe6a8',
  },
  atomic: {
    name: 'Atomic Alley', wall: '#0e3438', stripes: ['#62d3c5', '#f7f0d8', '#ff8a3d', '#d94c2b'], cream: '#fbf3da',
    carpet: '#123f44', carpetMotif: ['#ff8a3d', '#62d3c5'], wood: ['#ead09a', '#ddbd80', '#9a6a35'], trim: '#62d3c5', lamp: '#d6fff6',
  },
  starlite: {
    name: 'Starlite Lanes', wall: '#120b2e', stripes: ['#ff5fb0', '#b260ff', '#5f7bff', '#3fe0e8'], cream: '#efe6ff',
    carpet: '#1a1040', carpetMotif: ['#ff5fb0', '#3fe0e8'], wood: ['#b98a8e', '#a9797f', '#5b3550'], trim: '#3fe0e8', lamp: '#c9b8ff', cosmic: true,
  },
  sunset: {
    name: 'Sunset Bowl', wall: '#3b1220', stripes: ['#ffd25a', '#ff8f3c', '#ef4f43', '#a92a55'], cream: '#ffefd2',
    carpet: '#47151f', carpetMotif: ['#ff8f3c', '#ffd25a'], wood: ['#e8a866', '#da9353', '#8a4424'], trim: '#ffb14a', lamp: '#ffd0a0',
  },
  reading: {
    name: 'The Reading Room', wall: '#10261e', stripes: ['#d9b56a', '#9c7b3a', '#2f6b4f', '#1c4636'], cream: '#f0e7cc',
    carpet: '#142d24', carpetMotif: ['#d9b56a', '#7c2f2a'], wood: ['#cf9a5a', '#bf884a', '#6d3d1c'], trim: '#d9b56a', lamp: '#fff0c2',
  },
  velvet: {
    name: 'Championship Hall', wall: '#2b0712', stripes: ['#ffe08a', '#e8b13c', '#b3243f', '#6e0f27'], cream: '#fff3d6',
    carpet: '#35091a', carpetMotif: ['#e8b13c', '#b3243f'], wood: ['#f0c07a', '#e2ad64', '#92552a'], trim: '#ffd36b', lamp: '#fff2c4',
  },
};
