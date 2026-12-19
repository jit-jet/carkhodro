'use client';

import { createContext, useContext } from 'react';

const StoreBrand = createContext({ name: 'همکارخودرو', logo: '/logo.png' });
export const StoreBrandProvider = StoreBrand.Provider;

export function useStoreBrand() {
  return useContext(StoreBrand);
}

export function StoreName() {
  return useStoreBrand().name;
}
