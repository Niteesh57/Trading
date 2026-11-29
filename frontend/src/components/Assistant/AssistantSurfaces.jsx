import { useState } from 'react';
import { Surfaces } from './surfaces';

export function AssistantSurfaces({ children }) {
  const [registry] = useState(() => new Map());
  return <Surfaces.Provider value={registry}>{children}</Surfaces.Provider>;
}
