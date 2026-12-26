import {
  type DependencyList,
  type EffectCallback,
  useEffect,
  useRef,
} from "react";

export default function useUpdateEffect(
  effect: EffectCallback,
  deps?: DependencyList,
) {
  const isFirstRef = useRef(true);
  const effectRef = useRef(effect);
  effectRef.current = effect;

  useEffect(() => {
    if (isFirstRef.current) {
      isFirstRef.current = false;
      return;
    }
    return effectRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
