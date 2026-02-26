import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import path from "path";

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
    },
  });

  const PORT = 3000;

  // Game State
  const players: Record<string, any> = {};
  let trees: any[] = [];
  let woodCount = 0;

  // Initialize trees
  const spawnTrees = () => {
    const newTrees = [];
    for (let i = 0; i < 15; i++) {
      newTrees.push({
        id: `tree-${Math.random().toString(36).substr(2, 9)}`,
        x: Math.random() * 700 + 50,
        y: Math.random() * 500 + 50,
        health: 100,
        maxHealth: 100,
        type: Math.random() > 0.8 ? "large" : "normal",
      });
    }
    return newTrees;
  };

  trees = spawnTrees();

  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    // Assign a random color and position
    players[socket.id] = {
      id: socket.id,
      x: 400,
      y: 300,
      color: `hsl(${Math.random() * 360}, 70%, 50%)`,
      name: `Lumberjack ${Object.keys(players).length + 1}`,
      score: 0,
    };

    // Send initial state
    socket.emit("init", {
      players,
      trees,
      woodCount,
      myId: socket.id,
    });

    // Broadcast new player
    socket.broadcast.emit("playerJoined", players[socket.id]);

    socket.on("move", (pos) => {
      if (players[socket.id]) {
        players[socket.id].x = pos.x;
        players[socket.id].y = pos.y;
        socket.broadcast.emit("playerMoved", { id: socket.id, x: pos.x, y: pos.y });
      }
    });

    socket.on("hitTree", (treeId) => {
      const treeIndex = trees.findIndex((t) => t.id === treeId);
      if (treeIndex !== -1) {
        const tree = trees[treeIndex];
        
        // Cooperative bonus: check if other players are nearby
        let damage = 10;
        const nearbyPlayers = Object.values(players).filter(p => {
          if (p.id === socket.id) return false;
          const dist = Math.sqrt(Math.pow(p.x - tree.x, 2) + Math.pow(p.y - tree.y, 2));
          return dist < 80;
        });

        if (nearbyPlayers.length > 0) {
          damage *= 2.5; // Big boost for working together!
        }

        tree.health -= damage;

        if (tree.health <= 0) {
          const woodGained = tree.type === "large" ? 50 : 20;
          woodCount += woodGained;
          players[socket.id].score += woodGained;
          
          trees.splice(treeIndex, 1);
          
          // Respawn a tree after a delay
          setTimeout(() => {
            const newTree = {
              id: `tree-${Math.random().toString(36).substr(2, 9)}`,
              x: Math.random() * 700 + 50,
              y: Math.random() * 500 + 50,
              health: 100,
              maxHealth: 100,
              type: Math.random() > 0.8 ? "large" : "normal",
            };
            trees.push(newTree);
            io.emit("treeSpawned", newTree);
          }, 5000);

          io.emit("treeCut", { treeId, woodCount, woodGained, playerId: socket.id });
        } else {
          io.emit("treeHit", { treeId, health: tree.health, damage });
        }
      }
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
      delete players[socket.id];
      io.emit("playerLeft", socket.id);
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
