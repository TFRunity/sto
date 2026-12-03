package main

import (
	"context"
	"fmt"
	"net/url"
	"os"
	"os/signal"
	"syscall"
	"time"
	_ "time/tzdata" // Reports uses historical Moscow time even in the minimal runtime image.

	"github.com/AlexeBabanov/sto/chassis/config"
	"github.com/AlexeBabanov/sto/chassis/httpx"
	"github.com/AlexeBabanov/sto/chassis/logx"
	"github.com/AlexeBabanov/sto/chassis/outbox"
	"github.com/AlexeBabanov/sto/chassis/postgres"
	"github.com/AlexeBabanov/sto/chassis/rabbit"
	"github.com/AlexeBabanov/sto/chassis/reportdata"
	"github.com/AlexeBabanov/sto/reports/internal"
	"github.com/AlexeBabanov/sto/reports/migrations"
	"golang.org/x/sync/errgroup"
)

type Config struct {
	config.Base

	DatabaseURL config.Secret `env:"DATABASE_URL,notEmpty"`
	RabbitMQURL config.Secret `env:"RABBITMQ_URL,notEmpty"`
	UsersURL    url.URL       `env:"USERS_URL,notEmpty"`
}

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run(ctx context.Context) error {
	cfg, err := config.Load[Config]()
	if err != nil {
		return fmt.Errorf("load reports config: %w", err)
	}
	logger := logx.New("reports", cfg.LogLevel)
	pool, err := postgres.ConnectAndMigrate(ctx, cfg.DatabaseURL.Reveal(), migrations.FS, logger)
	if err != nil {
		return fmt.Errorf("prepare reports database: %w", err)
	}
	defer pool.Close()

	location, err := time.LoadLocation("Europe/Moscow")
	if err != nil {
		return fmt.Errorf("load Reports time zone: %w", err)
	}
	service := internal.New(pool, cfg.UsersURL, location, logger)
	app, err := service.HTTPHandler()
	if err != nil {
		return err
	}
	group, ctx := errgroup.WithContext(ctx)
	group.Go(func() error { return httpx.Run(ctx, cfg.HTTPAddr, app, logger) })
	group.Go(func() error {
		route := rabbit.Route{Queue: reportdata.ReportsQueue}
		return outbox.RunRoutedRabbit(ctx, pool, cfg.RabbitMQURL.Reveal(), route, reportdata.CommandsExchange, service.HandleReply, logger)
	})
	group.Go(func() error { service.RunDeadlines(ctx); return nil })
	return group.Wait()
}
