# Design system

The single source of truth is `apps/web/src/app/globals.css`. Use semantic classes (`bg-primary`, `text-foreground`, `border-border`) rather than inline colors. Shared primitive components live in `components/ui`; reusable layouts and general components live in `components/layout` and `components/shared`; domain components go in `features`. Staff and admin use the same dashboard shell. The initial palette is provisional; change tokens centrally. Dark mode is deferred.
