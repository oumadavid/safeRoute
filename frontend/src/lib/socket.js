import { io } from 'socket.io-client';
import { BACKEND_ORIGIN } from '@/config/backend';

class SocketService {
  constructor() {
    this.socket = null;
    this.userId = null;
  }

  connect(token, userId) {
    if (this.socket && this.userId === userId) {
      return this.socket;
    }

    if (this.socket) {
      this.disconnect();
    }

    this.userId = userId;
    this.socket = io(BACKEND_ORIGIN, {
      transports: ['websocket', 'polling'], 
      withCredentials: true,                
      auth: { token },                     
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      console.log('Socket connected:', this.socket.id);
      if (userId) {
        this.socket.emit('join-user-room', userId);
      }
    });

    this.socket.on('disconnect', (reason) => {
      console.warn('Socket disconnected:', reason);
    });

    this.socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error.message);
    });

    return this.socket;
  }

  updateAuth(token) {
    if (!token) return;
    if (!this.socket) return;
    this.socket.auth = { token };
    if (this.socket.connected) {
      this.socket.disconnect();
      this.socket.connect();
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.userId = null;
  }

  getSocket() {
    return this.socket;
  }
}

export default new SocketService();
