package storage

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sync"

	"review-dock/backend/models"

	"github.com/gofrs/flock"
)

type Service struct {
	mu       sync.RWMutex
	dataDir  string
	lockPath string
}

func NewService(appName string) (*Service, error) {
	userConfigDir, err := os.UserConfigDir()
	if err != nil {
		return nil, fmt.Errorf("could not determine user config dir: %w", err)
	}

	dataDir := filepath.Join(userConfigDir, appName)
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		return nil, fmt.Errorf("could not create data dir: %w", err)
	}

	return &Service{
		dataDir:  dataDir,
		lockPath: filepath.Join(dataDir, "app.lock"),
	}, nil
}

func (s *Service) getLock() *flock.Flock {
	return flock.New(s.lockPath)
}

// DataDir returns the path to the storage data directory.
// External services (e.g. the stats cache) can use this to co-locate their
// own files in the same directory without duplicating config-dir logic.
func (s *Service) DataDir() string {
	return s.dataDir
}

func (s *Service) ReadRepos() ([]models.Repository, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	filePath := filepath.Join(s.dataDir, "repos.json")
	file, err := os.Open(filePath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return []models.Repository{}, nil
		}
		return nil, err
	}
	defer file.Close()

	var data struct {
		Repositories []models.Repository `json:"repositories"`
	}

	if err := json.NewDecoder(file).Decode(&data); err != nil {
		if errors.Is(err, io.EOF) {
			return []models.Repository{}, nil
		}
		return nil, err
	}

	return data.Repositories, nil
}

func (s *Service) WriteRepos(repos []models.Repository) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	fl := s.getLock()
	if err := fl.Lock(); err != nil {
		return err
	}
	defer fl.Unlock()

	filePath := filepath.Join(s.dataDir, "repos.json")
	data := struct {
		Repositories []models.Repository `json:"repositories"`
	}{
		Repositories: repos,
	}

	return writeJSONAtomic(filePath, data)
}

func (s *Service) ReadSettings() (*models.Settings, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	filePath := filepath.Join(s.dataDir, "settings.json")
	file, err := os.Open(filePath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return &models.Settings{
				ConcurrencyLimit:     2,
				AmendCommitTimestamp: true,
				ForcePushAfterRebase: false,
				Theme:                "dark",
				CronMinBehind:        models.DefaultCronMinBehind,
			}, nil
		}
		return nil, err
	}
	defer file.Close()

	var settings models.Settings
	if err := json.NewDecoder(file).Decode(&settings); err != nil {
		return nil, err
	}
	settings.Normalize()

	return &settings, nil
}

func (s *Service) WriteSettings(settings *models.Settings) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	fl := s.getLock()
	if err := fl.Lock(); err != nil {
		return err
	}
	defer fl.Unlock()

	settings.Normalize()
	filePath := filepath.Join(s.dataDir, "settings.json")
	return writeJSONAtomic(filePath, settings)
}

func (s *Service) ReadSession() (*models.Session, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	filePath := filepath.Join(s.dataDir, "sessions.json")
	file, err := os.Open(filePath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, err
	}
	defer file.Close()

	var session models.Session
	if err := json.NewDecoder(file).Decode(&session); err != nil {
		return nil, err
	}

	return &session, nil
}

func (s *Service) WriteSession(session *models.Session) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	fl := s.getLock()
	if err := fl.Lock(); err != nil {
		return err
	}
	defer fl.Unlock()

	filePath := filepath.Join(s.dataDir, "sessions.json")
	if session == nil {
		return os.Remove(filePath)
	}

	return writeJSONAtomic(filePath, session)
}

func (s *Service) ReadReviewTemplate() (string, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	filePath := filepath.Join(s.dataDir, "review_template.txt")
	data, err := os.ReadFile(filePath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return "", nil
		}
		return "", err
	}
	return string(data), nil
}

func (s *Service) WriteReviewTemplate(template string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	fl := s.getLock()
	if err := fl.Lock(); err != nil {
		return err
	}
	defer fl.Unlock()

	filePath := filepath.Join(s.dataDir, "review_template.txt")
	return WriteFileAtomic(filePath, []byte(template), 0600)
}

// writeJSONAtomic encodes v (indented) and atomically replaces path.
func writeJSONAtomic(path string, v any) error {
	b, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return err
	}
	return WriteFileAtomic(path, append(b, '\n'), 0600)
}

// WriteFileAtomic writes data to a temp file in the same directory, fsyncs
// it and renames it over path, so a crash never leaves a truncated file.
func WriteFileAtomic(path string, data []byte, perm os.FileMode) error {
	tmp, err := os.CreateTemp(filepath.Dir(path), "."+filepath.Base(path)+".tmp-*")
	if err != nil {
		return err
	}
	name := tmp.Name()
	defer os.Remove(name) // no-op after a successful rename
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Chmod(perm); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Sync(); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(name, path)
}
