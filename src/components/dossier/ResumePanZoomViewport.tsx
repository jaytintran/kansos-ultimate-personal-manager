import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  TransformComponent,
  TransformWrapper,
  type ReactZoomPanPinchRef,
} from "react-zoom-pan-pinch";

export interface ResumePanZoomHandle {
  zoomIn: (step?: number) => void;
  zoomOut: (step?: number) => void;
  setScale: (scale: number) => void;
  fitToScreen: () => void;
  resetZoom: () => void;
}

interface ResumePanZoomViewportProps {
  children: React.ReactNode;
  initialScale?: number;
  fitOnInit?: boolean;
  minScale?: number;
  maxScale?: number;
  paddingClassName?: string;
  onScaleChange?: (scale: number) => void;
  className?: string;
  style?: React.CSSProperties;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"], .ProseMirror'));
}

export const ResumePanZoomViewport = forwardRef<
  ResumePanZoomHandle,
  ResumePanZoomViewportProps
>(
  (
    {
      children,
      initialScale = 1,
      fitOnInit = true,
      minScale = 0.25,
      maxScale = 2.5,
      paddingClassName = "p-8",
      onScaleChange,
      className = "",
      style,
    },
    ref,
  ) => {
    const transformRef = useRef<ReactZoomPanPinchRef | null>(null);
    const [spaceHeld, setSpaceHeld] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
    const lastDragMovedRef = useRef(false);

    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.code !== "Space") return;
        if (isEditableTarget(e.target)) return;
        // Do not hijack Space on focused buttons unless not inside button
        if (
          e.target instanceof HTMLElement &&
          e.target.tagName === "BUTTON"
        ) {
          return;
        }
        e.preventDefault();
        setSpaceHeld(true);
      };
      const handleKeyUp = (e: KeyboardEvent) => {
        if (e.code === "Space") setSpaceHeld(false);
      };
      const handleBlur = () => {
        setSpaceHeld(false);
        setIsDragging(false);
      };
      window.addEventListener("keydown", handleKeyDown);
      window.addEventListener("keyup", handleKeyUp);
      window.addEventListener("blur", handleBlur);
      return () => {
        window.removeEventListener("keydown", handleKeyDown);
        window.removeEventListener("keyup", handleKeyUp);
        window.removeEventListener("blur", handleBlur);
      };
    }, []);

    const fitToScreen = useCallback(() => {
      const ctx = transformRef.current;
      if (!ctx) return;
      void ctx.fitToView({
        mode: "contain",
        minScale,
        maxScale: 1.35,
        animationTime: 180,
      });
    }, [minScale]);

    useImperativeHandle(
      ref,
      () => ({
        zoomIn: (step = 0.18) => {
          transformRef.current?.zoomIn(step, 160);
        },
        zoomOut: (step = 0.18) => {
          transformRef.current?.zoomOut(step, 160);
        },
        setScale: (scale: number) => {
          transformRef.current?.centerView(scale, 180);
        },
        fitToScreen,
        resetZoom: () => {
          transformRef.current?.centerView(1, 180);
        },
      }),
      [fitToScreen],
    );

    return (
      <div
        className={`relative flex-1 min-h-0 overflow-hidden select-none ${
          isDragging
            ? "cursor-grabbing"
            : spaceHeld
              ? "cursor-grab"
              : "cursor-default"
        } ${className}`}
        style={style}
        onMouseDownCapture={(e) => {
          if (e.button === 1) {
            e.preventDefault();
          }
          pointerDownRef.current = { x: e.clientX, y: e.clientY };
          lastDragMovedRef.current = false;
        }}
        onMouseMoveCapture={(e) => {
          if (!pointerDownRef.current) return;
          const dx = e.clientX - pointerDownRef.current.x;
          const dy = e.clientY - pointerDownRef.current.y;
          if (dx * dx + dy * dy > 25) {
            lastDragMovedRef.current = true;
          }
        }}
        onClickCapture={(e) => {
          if (lastDragMovedRef.current) {
            e.stopPropagation();
            e.preventDefault();
            lastDragMovedRef.current = false;
          }
        }}
      >
        <TransformWrapper
          ref={transformRef}
          initialScale={initialScale}
          minScale={minScale}
          maxScale={maxScale}
          fitOnInit={fitOnInit}
          centerOnInit={true}
          limitToBounds={false}
          smooth={false}
          wheel={{ step: 0.06 }}
          pinch={{ step: 5 }}
          doubleClick={{ disabled: true }}
          panning={{
            allowLeftClickPan: true,
            allowMiddleClickPan: true,
            allowRightClickPan: false,
            suppressClickAfterPan: true,
            velocityDisabled: true,
          }}
          onPanningStart={() => setIsDragging(true)}
          onPanningStop={() => setIsDragging(false)}
          onInit={(ctx) => {
            onScaleChange?.(ctx.state.scale);
          }}
          onTransform={(_, state) => {
            onScaleChange?.(state.scale);
          }}
        >
          <TransformComponent
            wrapperStyle={{ width: "100%", height: "100%" }}
            contentStyle={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "center",
            }}
          >
            <div className={paddingClassName}>{children}</div>
          </TransformComponent>
        </TransformWrapper>
      </div>
    );
  },
);

ResumePanZoomViewport.displayName = "ResumePanZoomViewport";
