"use client";
import React, { useMemo, useEffect, useState, useCallback } from "react";
import {
  useEditor,
  EditorContent,
  Editor as TipTapEditor,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Collaboration from "@tiptap/extension-collaboration";
import { HandshakeClient } from "@hsps/client";
import * as Y from "yjs";
import * as awarenessProtocol from "y-protocols/awareness.js";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  BoldIcon,
  ItalicIcon,
  UnderlineIcon,
  SaveIcon,
  MousePointer2,
  WifiIcon,
  WifiOffIcon,
  CheckCircle2Icon,
} from "lucide-react";

// ============================================================================
// TYPES
// ============================================================================

interface RemoteCursor {
  clientID: number;
  name: string;
  x: number;
  y: number;
}

interface EditorMenuProps {
  editor: TipTapEditor | null;
  onSave?: () => void;
  isSaving?: boolean;
  isConnected?: boolean;
  lastSaved?: Date | null;
  isLeader?: boolean;
}

interface RemoteCursorsProps {
  cursors: Map<number, RemoteCursor>;
}

// ============================================================================
// UTILITIES
// ============================================================================

const BinaryEncoder = {
  toBase64: (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)),
  fromBase64: (base64: string): Uint8Array =>
    Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)),
};

// ============================================================================
// UI COMPONENTS
// ============================================================================

function EditorMenu({
  editor,
  onSave,
  isSaving,
  isConnected,
  lastSaved,
  isLeader,
}: EditorMenuProps) {
  const [mounted, setMounted] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);

  React.useEffect(() => {
    setMounted(true);
    setCurrentTime(Date.now());

    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  const getRelativeTime = () => {
    if (!lastSaved) return null;

    const seconds = Math.floor((currentTime - lastSaved.getTime()) / 1000);

    if (seconds < 10) return "a few seconds ago";
    if (seconds < 60) return `${seconds} seconds ago`;

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60)
      return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;

    return lastSaved.toLocaleDateString();
  };

  return (
    <div className="bg-card border-b border-border flex flex-row justify-between items-center gap-2 px-4 py-2.5">
      <div className="flex flex-row gap-1.5">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => editor?.chain().focus().toggleBold().run()}
          className="h-8 w-8 hover:bg-accent hover:text-accent-foreground"
        >
          <BoldIcon className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => editor?.chain().focus().toggleItalic().run()}
          className="h-8 w-8 hover:bg-accent hover:text-accent-foreground"
        >
          <ItalicIcon className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
          className="h-8 w-8 hover:bg-accent hover:text-accent-foreground"
          disabled={!editor?.can().chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          {isConnected ? (
            <WifiIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <WifiOffIcon className="w-4 h-4 text-red-600 dark:text-red-400" />
          )}
          <span className="text-xs text-muted-foreground font-medium">
            {isConnected ? "Connected" : "Offline"}
          </span>
        </div>

        {mounted && lastSaved && !isSaving && (
          <div className="flex items-center gap-2">
            <CheckCircle2Icon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs text-muted-foreground font-medium">
              {getRelativeTime()}
            </span>
          </div>
        )}

        {onSave && (
          <Button
            variant="default"
            size="sm"
            onClick={onSave}
            disabled={isSaving}
            className="flex items-center gap-2 h-8"
          >
            <SaveIcon className="w-4 h-4" />
            {isSaving ? "Saving..." : "Save"}
          </Button>
        )}
      </div>
    </div>
  );
}

function RemoteCursors({ cursors }: RemoteCursorsProps) {
  return (
    <>
      {Array.from(cursors.values()).map((cursor) => (
        <div
          key={cursor.clientID}
          className="absolute pointer-events-none z-50 flex items-center gap-2 transition-all duration-300 ease-out"
          style={{ left: cursor.x, top: cursor.y }}
        >
          <MousePointer2
            className="h-5 w-5 drop-shadow-md"
            fill="hsl(var(--primary))"
            stroke="hsl(var(--background))"
            strokeWidth={0.5}
          />
          <Badge
            variant="default"
            className="text-xs font-medium shadow-md px-2.5 py-0.5"
          >
            {cursor.name}
          </Badge>
        </div>
      ))}
    </>
  );
}

// ============================================================================
// MAIN EDITOR COMPONENT
// ============================================================================

export default function Editor({ document_id }: { document_id: string }) {
  const [editorContainer, setEditorContainer] = useState<HTMLDivElement | null>(
    null
  );
  const [remoteCursors, setRemoteCursors] = useState<Map<number, RemoteCursor>>(
    new Map()
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [isLeader, setIsLeader] = useState(false);

  const previousCursorsRef = React.useRef<Map<number, RemoteCursor>>(new Map());
  const autoSaveTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);
  const hasInitializedConnectionRef = React.useRef(false);
  const isConnectedRef = React.useRef(false);

  const [ydoc] = useState(() => new Y.Doc());
  const [awarenessState] = useState(
    () => new awarenessProtocol.Awareness(ydoc)
  );
  const [websocketClient] = useState(
    () => new HandshakeClient("ws://localhost:5005")
  );

  const currentUserName = useMemo(() => {
    return `User ${awarenessState.clientID}`;
  }, [awarenessState.clientID]);

  // ============================================================================
  // LEADERSHIP ELECTION
  // ============================================================================

  const determineLeadership = useCallback(() => {
    const allClientIds = Array.from(awarenessState.getStates().keys());
    const lowestClientId = Math.min(...allClientIds);
    const amILeader = awarenessState.clientID === lowestClientId;

    setIsLeader((previousValue) => {
      return previousValue !== amILeader ? amILeader : previousValue;
    });

    return amILeader;
  }, [awarenessState]);

  useEffect(() => {
    determineLeadership();

    const handleClientChange = () => {
      determineLeadership();
    };

    awarenessState.on("change", handleClientChange);

    return () => {
      awarenessState.off("change", handleClientChange);
    };
  }, [awarenessState, determineLeadership]);

  // ============================================================================
  // CURSOR EXTRACTION
  // ============================================================================

  const extractRemoteCursors = useCallback(() => {
    const cursorMap = new Map<number, RemoteCursor>();

    awarenessState.getStates().forEach((state, clientID) => {
      if (clientID === awarenessState.clientID) return;

      const { cursor } = state as any;
      if (cursor?.x !== undefined && cursor?.y !== undefined) {
        cursorMap.set(clientID, {
          clientID,
          name: cursor.name || "Anonymous",
          x: cursor.x,
          y: cursor.y,
        });
      }
    });

    return cursorMap;
  }, [awarenessState]);

  // ============================================================================
  // BROWSER WINDOW LIFECYCLE
  // ============================================================================

  useEffect(() => {
    const notifyDisconnect = () => {
      awarenessProtocol.removeAwarenessStates(
        awarenessState,
        [awarenessState.clientID],
        "window unload"
      );
    };

    window.addEventListener("beforeunload", notifyDisconnect);

    return () => {
      window.removeEventListener("beforeunload", notifyDisconnect);
    };
  }, [awarenessState]);

  // ============================================================================
  // WEBSOCKET SYNCHRONIZATION
  // ============================================================================

  useEffect(() => {
    if (!websocketClient || hasInitializedConnectionRef.current) return;
    hasInitializedConnectionRef.current = true;

    let isActive = true;
    let awarenessThrottleTimeout: NodeJS.Timeout | null = null;
    let lastAwarenessBroadcast = 0;

    const broadcastDocumentUpdate = (binaryUpdate: Uint8Array) => {
      if (!isActive || !isConnectedRef.current) return;

      websocketClient.push(document_id, {
        message: BinaryEncoder.toBase64(binaryUpdate),
        type: "ydoc_update",
        document_id: document_id,
      });
    };

    const broadcastAwarenessUpdate = () => {
      if (!isActive || !isConnectedRef.current) return;

      const binaryUpdate = awarenessProtocol.encodeAwarenessUpdate(
        awarenessState,
        [awarenessState.clientID]
      );

      websocketClient.push(document_id, {
        message: BinaryEncoder.toBase64(binaryUpdate),
        type: "awareness_update",
        document_id: document_id,
      });

      lastAwarenessBroadcast = Date.now();
    };

    const handleLocalAwarenessChange = ({ added, updated, removed }: any) => {
      if (!added.length && !updated.length && !removed.length) return;

      const timeSinceLastBroadcast = Date.now() - lastAwarenessBroadcast;

      if (awarenessThrottleTimeout) {
        clearTimeout(awarenessThrottleTimeout);
      }

      if (timeSinceLastBroadcast >= 1000) {
        broadcastAwarenessUpdate();
      } else {
        awarenessThrottleTimeout = setTimeout(
          broadcastAwarenessUpdate,
          1000 - timeSinceLastBroadcast
        );
      }
    };

    const handleLocalDocumentChange = (
      binaryUpdate: Uint8Array,
      origin: unknown
    ) => {
      if (origin !== "remote") {
        broadcastDocumentUpdate(binaryUpdate);
      }
    };

    const handleIncomingMessage = (payload: any) => {
      if (!payload.message || typeof payload.message !== "string") return;

      try {
        const binaryUpdate = BinaryEncoder.fromBase64(payload.message);

        if (payload.type === "ydoc_update") {
          Y.applyUpdate(ydoc, binaryUpdate, "remote");
        } else if (payload.type === "awareness_update") {
          awarenessProtocol.applyAwarenessUpdate(
            awarenessState,
            binaryUpdate,
            null
          );

          const newCursors = extractRemoteCursors();
          const previousCursors = previousCursorsRef.current;

          const hasChanges =
            newCursors.size !== previousCursors.size ||
            Array.from(newCursors).some(([id, cursor]) => {
              const prev = previousCursors.get(id);
              return (
                !prev ||
                prev.x !== cursor.x ||
                prev.y !== cursor.y ||
                prev.name !== cursor.name
              );
            });

          if (hasChanges) {
            previousCursorsRef.current = newCursors;
            setRemoteCursors(newCursors);
          }
        }
      } catch {}
    };

    const initializeConnection = async () => {
      try {
        await websocketClient.connect();
        isConnectedRef.current = true;
        setIsConnected(true);

        websocketClient.link(document_id, handleIncomingMessage);
        ydoc.on("update", handleLocalDocumentChange);
        awarenessState.on("update", handleLocalAwarenessChange);
      } catch {
        isConnectedRef.current = false;
        setIsConnected(false);
      }
    };

    initializeConnection();

    return () => {
      isActive = false;
      hasInitializedConnectionRef.current = false;
      isConnectedRef.current = false;
      setIsConnected(false);

      if (awarenessThrottleTimeout) clearTimeout(awarenessThrottleTimeout);

      ydoc.off("update", handleLocalDocumentChange);
      awarenessState.off("update", handleLocalAwarenessChange);
      websocketClient.disconnect?.();
    };
  }, [
    ydoc,
    awarenessState,
    document_id,
    extractRemoteCursors,
    websocketClient,
  ]);

  // ============================================================================
  // CURSOR TRACKING
  // ============================================================================

  useEffect(() => {
    if (!editorContainer || !awarenessState) return;

    let lastCursorUpdate = 0;
    let isMouseInsideEditor = false;

    const updateCursorPosition = (event: MouseEvent) => {
      const now = Date.now();
      if (now - lastCursorUpdate < 1000) return;
      lastCursorUpdate = now;

      const containerBounds = editorContainer.getBoundingClientRect();
      const relativeX = event.clientX - containerBounds.left;
      const relativeY = event.clientY - containerBounds.top;

      awarenessState.setLocalStateField("cursor", {
        name: currentUserName,
        x: relativeX,
        y: relativeY,
      });

      isMouseInsideEditor = true;
    };

    const clearCursorPosition = () => {
      awarenessState.setLocalStateField("cursor", null);
      isMouseInsideEditor = false;
    };

    editorContainer.addEventListener("mousemove", updateCursorPosition, {
      passive: true,
    });
    editorContainer.addEventListener("mouseleave", clearCursorPosition);

    return () => {
      editorContainer.removeEventListener("mousemove", updateCursorPosition);
      editorContainer.removeEventListener("mouseleave", clearCursorPosition);

      if (isMouseInsideEditor) {
        awarenessState.setLocalStateField("cursor", null);
      }
    };
  }, [awarenessState, currentUserName, editorContainer]);

  // ============================================================================
  // TIPTAP EDITOR
  // ============================================================================

  const editor = useEditor({
    extensions: [StarterKit, Collaboration.configure({ document: ydoc })],
    immediatelyRender: false,
  });

  // ============================================================================
  // DATABASE OPERATIONS
  // ============================================================================

  useEffect(() => {
    const loadDocumentFromDatabase = async () => {
      try {
        const response = await fetch(`/api/documents/${document_id}`);

        if (response.status === 404) {
          setIsLoading(false);
          return;
        }

        if (response.ok) {
          const data = await response.json();

          if (data.ydocState) {
            const binaryString = atob(data.ydocState);
            const binaryData = new Uint8Array(binaryString.length);

            for (let i = 0; i < binaryString.length; i++) {
              binaryData[i] = binaryString.charCodeAt(i);
            }

            Y.applyUpdate(ydoc, binaryData);
          }

          // Set initial lastSaved if available from DB
          if (data.updatedAt) {
            const savedTime = new Date(data.updatedAt);
            setLastSaved(savedTime);
            awarenessState.setLocalStateField("lastSaved", savedTime.getTime());
          }
        }
      } catch {
      } finally {
        setIsLoading(false);
      }
    };

    loadDocumentFromDatabase();
  }, [document_id, ydoc, awarenessState]);

  const saveDocumentToDatabase = useCallback(async () => {
    if (isSaving) return;

    setIsSaving(true);
    try {
      const stateSnapshot = Y.encodeStateAsUpdate(ydoc);
      const base64Snapshot = btoa(String.fromCharCode(...stateSnapshot));

      await fetch(`/api/documents/${document_id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ydocState: base64Snapshot }),
      });

      const saveTime = new Date();
      setLastSaved(saveTime);

      // Broadcast save status to all clients via awareness
      awarenessState.setLocalStateField("lastSaved", saveTime.getTime());
    } catch {
    } finally {
      setIsSaving(false);
    }
  }, [ydoc, document_id, isSaving, awarenessState]);

  // Listen for save status updates from all clients
  useEffect(() => {
    const handleAwarenessChange = () => {
      let mostRecentSave: number | null = null;

      awarenessState.getStates().forEach((state) => {
        const savedTime = (state as any).lastSaved;
        if (savedTime && (!mostRecentSave || savedTime > mostRecentSave)) {
          mostRecentSave = savedTime;
        }
      });

      if (mostRecentSave) {
        setLastSaved(new Date(mostRecentSave));
      }
    };

    awarenessState.on("change", handleAwarenessChange);

    return () => {
      awarenessState.off("change", handleAwarenessChange);
    };
  }, [awarenessState]);

  // ============================================================================
  // AUTO-SAVE: DEBOUNCED APPROACH
  // ============================================================================
  // IMPORTANT NOTES:
  //
  // 1. DEBOUNCED SAVING (not fixed interval):
  //    - Timer RESETS on every edit
  //    - Only saves 30 seconds AFTER user stops typing
  //    - Example: If user types continuously for 10 minutes, NO save happens
  //      until 30 seconds after they stop
  //
  // 2. WHY THIS APPROACH?
  //    - Reduces database writes (efficiency like Figma)
  //    - Real-time sync via WebSocket is instant (users see changes immediately)
  //    - Database is only for persistence, not real-time collaboration
  //
  // 3. TRADE-OFF:
  //    ✅ Pros: Fewer DB writes, better performance, lower costs
  //    ⚠️  Cons: If server crashes during active editing, recent changes
  //             (last 30+ seconds) could be lost
  //
  // 4. ONLY LEADER SAVES:
  //    - Leadership election ensures only one client writes to DB
  //    - Prevents duplicate/conflicting writes
  //    - Leader = client with lowest clientID
  //
  // 5. ALTERNATIVE: Fixed interval would save every 30s regardless of activity
  //    (safer but more DB writes)
  // ============================================================================
  useEffect(() => {
    if (!isLeader) return;

    const scheduleAutoSave = () => {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }

      // Auto-save after 30 seconds of inactivity (Figma-style approach)
      autoSaveTimeoutRef.current = setTimeout(() => {
        saveDocumentToDatabase();
      }, 30000);
    };

    ydoc.on("update", scheduleAutoSave);

    return () => {
      ydoc.off("update", scheduleAutoSave);

      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }
    };
  }, [ydoc, saveDocumentToDatabase, isLeader]);

  const handleManualSave = async () => {
    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
    }
    await saveDocumentToDatabase();
  };

  // ============================================================================
  // RENDER
  // ============================================================================

  if (isLoading) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <p>Loading document...</p>
      </div>
    );
  }

  return (
    <div className="h-full w-full flex flex-col">
      <EditorMenu
        editor={editor}
        onSave={handleManualSave}
        isSaving={isSaving}
        isConnected={isConnected}
        lastSaved={lastSaved}
        isLeader={isLeader}
      />

      <div ref={setEditorContainer} className="flex-1 relative overflow-auto">
        <div className="p-3">
          <EditorContent editor={editor} className="prose mirror-wrapper" />
        </div>

        <RemoteCursors cursors={remoteCursors} />

        {isLeader && isConnected && (
          <div className="absolute bottom-3 right-3 pointer-events-none">
            <Badge
              variant="outline"
              className="text-[10px] font-medium bg-card/90 backdrop-blur-sm px-2 py-0.5"
            >
              Sync Leader
            </Badge>
          </div>
        )}
      </div>
    </div>
  );
}
