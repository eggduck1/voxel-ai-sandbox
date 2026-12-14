import { useEffect } from 'react';
import { io, Socket } from 'socket.io-client';
import { useWorldStore } from '../store/useWorldStore';
import {
  AgentState,
  BlockDelta,
  BlockType,
  ChatMessage,
  DiaryEntry,
  SerializedChunk,
  ThoughtLogEntry,
  Vec3,
  WorldProp,
} from '../types/world';

const BACKEND_URL =
  import.meta.env.VITE_BACKEND_URL ||
  (import.meta.env.DEV ? 'http://localhost:3001' : window.location.origin);

let sharedSocket: Socket | null = null;

export function getSocket(): Socket | null {
  return sharedSocket;
}

export function sendUserChat(message: string) {
  sharedSocket?.emit('user:chat', { message });
}

export function userSetBlock(x: number, y: number, z: number, block_type: BlockType) {
  sharedSocket?.emit('world:user_set_block', { x, y, z, block_type });
}

export function useSocketBridge() {
  useEffect(() => {
    const socket = io(BACKEND_URL, {
      transports: ['websocket', 'polling'],
    });
    sharedSocket = socket;

    const store = useWorldStore.getState();

    socket.on('connect', () => {
      store.setConnected(true);
    });

    socket.on('disconnect', () => {
      store.setConnected(false);
    });

    socket.on(
      'world:init',
      (payload: {
        chunks: SerializedChunk[];
        props: WorldProp[];
        agent: AgentState;
        thoughts: ThoughtLogEntry[];
        chat: ChatMessage[];
        diary: DiaryEntry[];
        hasApiKey: boolean;
        requiresApiKey?: boolean;
      }) => {
        const state = useWorldStore.getState();
        state.initWorld(payload);
      }
    );

    socket.on('world:blocks_updated', (deltas: BlockDelta[]) => {
      useWorldStore.getState().applyBlockDeltas(deltas);
    });

    socket.on('world:props_updated', (props: WorldProp[]) => {
      useWorldStore.getState().setProps(props);
    });

    socket.on('agent:state', (agent: AgentState) => {
      useWorldStore.getState().setAgentState(agent);
    });

    socket.on('agent:path', (path: Vec3[]) => {
      useWorldStore.getState().setAgentPath(path);
    });

    socket.on('thought:log', (entry: ThoughtLogEntry) => {
      useWorldStore.getState().addThought(entry);
    });

    socket.on('chat:message', (msg: ChatMessage) => {
      useWorldStore.getState().addChat(msg);
    });

    socket.on('diary:entry', (entry: DiaryEntry) => {
      useWorldStore.getState().addDiary(entry);
    });

    return () => {
      socket.disconnect();
      sharedSocket = null;
    };
  }, []);
}
