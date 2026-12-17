# Marcel

Marcel builds and deploys projects from GitHub. Each deployment gets a preview URL, and you can promote a release to production, roll back to a previous version, or connect a custom domain.

## Deployment infrastructure

![How Marcel queues a GitHub commit, builds it on Fargate, publishes a Lambda version, and serves kitkat.blog through CloudFront](docs/marcel-infrastructure.excalidraw.png)

[View full-size diagram](docs/marcel-infrastructure.excalidraw.png) · [Editable Excalidraw source](docs/marcel-infrastructure.excalidraw)
