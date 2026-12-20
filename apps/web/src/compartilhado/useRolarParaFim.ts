import { useEffect, useRef } from 'react';

/** Mantém a lista rolada até a última mensagem quando chega algo novo. */
export function useRolarParaFim<T extends HTMLElement>(dependencia: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [dependencia]);
  return ref;
}
