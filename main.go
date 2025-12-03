package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	_ "github.com/mattn/go-sqlite3"
)

var (
	aesKey  = []byte("Neon_Ascent#2025!!@HenryXiaoYang")
	signKey = []byte("Neon_AscentSig#202@5HenryXiaoYang!")
	db      *sql.DB
	mu      sync.RWMutex
)

type Score struct {
	Name      string `json:"name"`
	Score     int    `json:"score"`
	Character string `json:"character"`
	Timestamp int64  `json:"timestamp"`
}

func initDB() {
	os.MkdirAll("./data", 0755)
	var err error
	db, err = sql.Open("sqlite3", "./data/scores.db")
	if err != nil {
		panic(err)
	}
	db.Exec(`CREATE TABLE IF NOT EXISTS scores (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		name TEXT NOT NULL,
		score INTEGER NOT NULL,
		character TEXT NOT NULL,
		fingerprint TEXT NOT NULL,
		ip TEXT NOT NULL,
		user_agent TEXT NOT NULL,
		timestamp INTEGER NOT NULL
	)`)
	db.Exec(`CREATE INDEX IF NOT EXISTS idx_score ON scores(score DESC)`)
	db.Exec(`CREATE INDEX IF NOT EXISTS idx_fingerprint ON scores(fingerprint)`)
}

func aesEncrypt(data []byte) (string, error) {
	block, err := aes.NewCipher(aesKey)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	ciphertext := gcm.Seal(nonce, nonce, data, nil)
	return base64.StdEncoding.EncodeToString(ciphertext), nil
}

func aesDecrypt(encrypted string) ([]byte, error) {
	data, err := base64.StdEncoding.DecodeString(encrypted)
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(aesKey)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonceSize := gcm.NonceSize()
	if len(data) < nonceSize {
		return nil, err
	}
	nonce, ciphertext := data[:nonceSize], data[nonceSize:]
	return gcm.Open(nil, nonce, ciphertext, nil)
}

func verifyHMAC(data []byte, sigBase64 string) bool {
	sig, err := base64.StdEncoding.DecodeString(sigBase64)
	if err != nil {
		return false
	}
	mac := hmac.New(sha256.New, signKey)
	mac.Write(data)
	expected := mac.Sum(nil)
	return hmac.Equal(sig, expected)
}

func getScores() []Score {
	rows, err := db.Query("SELECT name, score, character, timestamp FROM scores ORDER BY score DESC LIMIT 100")
	if err != nil {
		return []Score{}
	}
	defer rows.Close()
	var scores []Score
	for rows.Next() {
		var s Score
		rows.Scan(&s.Name, &s.Score, &s.Character, &s.Timestamp)
		scores = append(scores, s)
	}
	return scores
}

func main() {
	initDB()
	defer db.Close()

	r := gin.Default()

	r.Use(func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Content-Type")
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(204)
			return
		}
		c.Next()
	})

	r.Static("/assets", "./frontend/dist/assets")
	r.StaticFile("/", "./frontend/dist/index.html")
	r.StaticFile("/favicon.ico", "./frontend/dist/favicon.ico")
	r.NoRoute(func(c *gin.Context) {
		c.File("./frontend/dist/index.html")
	})

	r.GET("/api/ping", func(c *gin.Context) {
		c.JSON(200, gin.H{"message": "pong"})
	})

	r.GET("/api/scores", func(c *gin.Context) {
		mu.RLock()
		scores := getScores()
		mu.RUnlock()
		data, _ := json.Marshal(scores)
		encrypted, _ := aesEncrypt(data)
		c.JSON(http.StatusOK, gin.H{"payload": encrypted})
	})

	r.POST("/api/scores", func(c *gin.Context) {
		var req struct {
			Data string `json:"data"`
			Sig  string `json:"sig"`
		}
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request"})
			return
		}

		decrypted, err := aesDecrypt(req.Data)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "decryption failed"})
			return
		}

		// Verify HMAC signature
		if !verifyHMAC(decrypted, req.Sig) {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid signature"})
			return
		}

		// Parse: timestamp(8) + score(4) + fpLen(1) + fp + nameLen(1) + name + charLen(1) + char
		if len(decrypted) < 14 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid data"})
			return
		}

		offset := 0
		ts := int64(binary.BigEndian.Uint64(decrypted[offset : offset+8]))
		offset += 8
		if time.Now().UnixMilli()-ts > 300000 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "expired"})
			return
		}

		scoreVal := int(binary.BigEndian.Uint32(decrypted[offset : offset+4]))
		offset += 4

		fpLen := int(decrypted[offset])
		offset++
		if len(decrypted) < offset+fpLen+2 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid data"})
			return
		}
		fingerprint := string(decrypted[offset : offset+fpLen])
		offset += fpLen

		nameLen := int(decrypted[offset])
		offset++
		if len(decrypted) < offset+nameLen+1 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid data"})
			return
		}
		name := string(decrypted[offset : offset+nameLen])
		offset += nameLen

		charLen := int(decrypted[offset])
		offset++
		if len(decrypted) < offset+charLen {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid data"})
			return
		}
		character := string(decrypted[offset : offset+charLen])

		if len(name) == 0 || len(name) > 12 || scoreVal < 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid data"})
			return
		}

		// Get client info
		clientIP := c.ClientIP()
		userAgent := c.GetHeader("User-Agent")

		// Rate limit: check recent submissions from same fingerprint
		var recentCount int
		db.QueryRow("SELECT COUNT(*) FROM scores WHERE fingerprint = ? AND timestamp > ?",
			fingerprint, time.Now().Unix()-60).Scan(&recentCount)
		if recentCount >= 3 {
			c.JSON(http.StatusTooManyRequests, gin.H{"error": "rate limited"})
			return
		}

		mu.Lock()
		db.Exec("INSERT INTO scores (name, score, character, fingerprint, ip, user_agent, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)",
			name, scoreVal, character, fingerprint, clientIP, userAgent, time.Now().Unix())
		mu.Unlock()

		c.JSON(http.StatusOK, gin.H{"success": true})
	})

	r.Run(":8080")
}
