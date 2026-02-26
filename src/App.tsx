/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useRef } from 'react';
import { Stage, Layer, Rect, Circle, Text, Group } from 'react-konva';
import { io, Socket } from 'socket.io-client';
import { TreeDeciduous, Users, Axe, Trophy } from 'lucide-react';
import confetti from 'canvas-confetti';

interface Player {
  id: string;
  x: number;
  y: number;
  color: string;
  name: string;
  score: number;
}

interface Tree {
  id: string;
  x: number;
  y: number;
  health: number;
  maxHealth: number;
  type: 'normal' | 'large';
}

export default function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [players, setPlayers] = useState<Record<string, Player>>({});
  const [trees, setTrees] = useState<Tree[]>([]);
  const [woodCount, setWoodCount] = useState(0);
  const [myId, setMyId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [lastHit, setLastHit] = useState<number>(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });

  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);

    newSocket.on('connect', () => {
      setConnected(true);
    });

    newSocket.on('init', (data) => {
      setPlayers(data.players);
      setTrees(data.trees);
      setWoodCount(data.woodCount);
      setMyId(data.myId);
    });

    newSocket.on('playerJoined', (player) => {
      setPlayers((prev) => ({ ...prev, [player.id]: player }));
    });

    newSocket.on('playerMoved', (data) => {
      setPlayers((prev) => ({
        ...prev,
        [data.id]: { ...prev[data.id], x: data.x, y: data.y },
      }));
    });

    newSocket.on('playerLeft', (id) => {
      setPlayers((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    });

    newSocket.on('treeHit', (data) => {
      setTrees((prev) =>
        prev.map((t) => (t.id === data.treeId ? { ...t, health: data.health } : t))
      );
    });

    newSocket.on('treeCut', (data) => {
      setTrees((prev) => prev.filter((t) => t.id !== data.treeId));
      setWoodCount(data.woodCount);
      setPlayers((prev) => ({
        ...prev,
        [data.playerId]: { ...prev[data.playerId], score: prev[data.playerId].score + data.woodGained }
      }));
      
      if (data.playerId === newSocket.id) {
        confetti({
          particleCount: 40,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#4ade80', '#166534', '#facc15']
        });
      }
    });

    newSocket.on('treeSpawned', (tree) => {
      setTrees((prev) => [...prev, tree]);
    });

    return () => {
      newSocket.close();
    };
  }, []);

  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.offsetWidth,
          height: containerRef.current.offsetHeight,
        });
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleMouseMove = (e: any) => {
    if (!socket || !myId) return;
    const stage = e.target.getStage();
    const pointerPos = stage.getPointerPosition();
    if (pointerPos) {
      socket.emit('move', { x: pointerPos.x, y: pointerPos.y });
      setPlayers((prev) => ({
        ...prev,
        [myId]: { ...prev[myId], x: pointerPos.x, y: pointerPos.y },
      }));
    }
  };

  const handleTreeClick = (treeId: string) => {
    const now = Date.now();
    if (now - lastHit < 300) return; // Cooldown
    
    const tree = trees.find(t => t.id === treeId);
    const me = players[myId!];
    if (!tree || !me) return;

    const dist = Math.sqrt(Math.pow(me.x - tree.x, 2) + Math.pow(me.y - tree.y, 2));
    if (dist < 100) {
      socket?.emit('hitTree', treeId);
      setLastHit(now);
    }
  };

  if (!connected) {
    return (
      <div className="flex items-center justify-center h-screen bg-stone-900 text-stone-100 font-sans">
        <div className="text-center space-y-4">
          <div className="animate-spin inline-block w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full"></div>
          <p className="text-xl font-medium">Connecting to the Forest...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-stone-900 overflow-hidden font-sans">
      {/* Header / Stats */}
      <div className="flex items-center justify-between px-8 py-4 bg-stone-800 border-b border-white/5 shadow-lg z-10">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <TreeDeciduous className="text-emerald-500 w-6 h-6" />
            <h1 className="text-2xl font-bold tracking-tight text-white italic">LUMBERJACK DUO</h1>
          </div>
          <div className="h-8 w-px bg-white/10" />
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-stone-700/50 px-3 py-1.5 rounded-lg border border-white/5">
              <Axe className="text-amber-600 w-5 h-5" />
              <span className="font-mono text-lg font-bold text-amber-100">{woodCount}</span>
            </div>
            <div className="flex items-center gap-2 bg-stone-700/50 px-3 py-1.5 rounded-lg border border-white/5">
              <Users className="text-sky-400 w-5 h-5" />
              <span className="font-mono text-lg font-bold text-sky-100">{Object.keys(players).length}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-xs uppercase tracking-widest text-stone-400 font-semibold">Cooperative Bonus</p>
            <p className="text-sm text-emerald-400 font-medium">Hit trees together for 2.5x damage!</p>
          </div>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar / Leaderboard */}
        <div className="w-64 bg-stone-800/50 border-r border-white/5 p-6 space-y-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-stone-400">
              <Trophy className="w-4 h-4" />
              <h2 className="text-xs font-bold uppercase tracking-widest">Leaderboard</h2>
            </div>
            <div className="space-y-2">
              {Object.values(players)
                .sort((a, b) => b.score - a.score)
                .map((p) => (
                  <div key={p.id} className="flex items-center justify-between p-2 rounded-md bg-stone-700/30 border border-white/5">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: p.color }} />
                      <span className={`text-sm font-medium ${p.id === myId ? 'text-white' : 'text-stone-300'}`}>
                        {p.name.split(' ')[0]}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-stone-400">{p.score}</span>
                  </div>
                ))}
            </div>
          </div>

          <div className="pt-6 border-t border-white/5 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-widest text-stone-400">How to play</h2>
            <ul className="text-xs text-stone-400 space-y-2 list-disc pl-4">
              <li>Move your mouse to walk</li>
              <li>Click trees to chop them</li>
              <li>Stand near a friend to chop <span className="text-emerald-400 font-bold">FASTER</span></li>
              <li>Large trees give more wood</li>
            </ul>
          </div>
        </div>

        {/* Game Canvas */}
        <div ref={containerRef} className="flex-1 relative cursor-crosshair">
          <Stage
            width={dimensions.width}
            height={dimensions.height}
            onMouseMove={handleMouseMove}
          >
            <Layer>
              {/* Grass Background */}
              <Rect
                x={0}
                y={0}
                width={dimensions.width}
                height={dimensions.height}
                fill="#1c1917"
              />
              
              {/* Trees */}
              {trees.map((tree) => (
                <Group 
                  key={tree.id} 
                  x={tree.x} 
                  y={tree.y} 
                  onClick={() => handleTreeClick(tree.id)}
                  onTap={() => handleTreeClick(tree.id)}
                >
                  {/* Trunk */}
                  <Rect
                    x={-5}
                    y={0}
                    width={10}
                    height={20}
                    fill="#451a03"
                    cornerRadius={2}
                  />
                  {/* Leaves */}
                  <Circle
                    x={0}
                    y={-10}
                    radius={tree.type === 'large' ? 25 : 15}
                    fill={tree.type === 'large' ? '#064e3b' : '#065f46'}
                    shadowBlur={5}
                    shadowColor="black"
                    shadowOpacity={0.3}
                  />
                  {/* Health Bar Background */}
                  <Rect
                    x={-15}
                    y={25}
                    width={30}
                    height={4}
                    fill="#444"
                    cornerRadius={2}
                  />
                  {/* Health Bar Fill */}
                  <Rect
                    x={-15}
                    y={25}
                    width={(tree.health / tree.maxHealth) * 30}
                    height={4}
                    fill="#10b981"
                    cornerRadius={2}
                  />
                </Group>
              ))}

              {/* Players */}
              {Object.values(players).map((p) => (
                <Group key={p.id} x={p.x} y={p.y}>
                  {/* Player Body */}
                  <Circle
                    radius={12}
                    fill={p.color}
                    shadowBlur={10}
                    shadowColor={p.color}
                    shadowOpacity={0.5}
                  />
                  {/* Axe (Visual representation) */}
                  <Rect
                    x={8}
                    y={-4}
                    width={12}
                    height={2}
                    fill="#94a3b8"
                    rotation={-20}
                  />
                  {/* Name Tag */}
                  <Text
                    text={p.name}
                    x={-25}
                    y={-25}
                    width={50}
                    align="center"
                    fontSize={10}
                    fill="white"
                    fontStyle="bold"
                  />
                </Group>
              ))}
            </Layer>
          </Stage>
        </div>
      </div>
    </div>
  );
}
