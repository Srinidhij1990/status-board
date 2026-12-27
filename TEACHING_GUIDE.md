# Platform Status Board: classroom teaching guide

From "it runs on my VM" to an automated production deployment.

Each part has **commands**, what you should **see**, and what to **say** to students.

## 0. The class at a glance

| Part | Topic | Where |
|---|---|---|
| A | Prepare two VMs and sample applications | DEV and PROD VM |
| B | Run the application without Docker | DEV VM |
| C | Put it in a container, file by file | DEV VM |
| D | Develop and test in containers | DEV VM |
| E | GitHub, access token, CI on Ubuntu | DEV VM and github.com |
| F | Self-hosted runner and production | PROD VM |
| G | Secrets | github.com |
| H | Change, break, roll back | All |

| Name | Role | Runs |
|---|---|---|
| DEV VM (Ubuntu or RHEL) | Developer machine | Sample containers, the app on port 3000 |
| GitHub-hosted runner (Ubuntu) | Test machine, created per job | Tests |
| PROD VM (Ubuntu or RHEL) | Production, self-hosted runner | Other sample apps, our app on port 8080 |

**About IP addresses.** Your VMs are reachable on your network, so use their IPs directly in the browser and SSH. Find them with `hostname -I`. Below, replace `DEV_IP` and `PROD_IP` with the real addresses. GitHub itself never needs these IPs: the runner on PROD calls out to GitHub over HTTPS (443).

**Before class:** use lab VMs, confirm company policy allows connecting them to github.com, keep the repository private, and put no company code or data in it.

---

## Part A. Prepare the VMs

### A1. Create the VMs
On your hypervisor create two VMs: 2 vCPU, 4 GB RAM, 25 GB disk, OpenSSH server enabled, outbound internet. Each VM can be **Ubuntu Server 24.04/26.04 LTS** or **RHEL 9/10**, in any combination.

Only these steps differ by OS; everything else is identical:

| Step | Ubuntu | Red Hat |
|---|---|---|
| Install Docker (A2) | `apt` | `dnf` |
| Open port 3000 (B3) | `ufw` | `firewall-cmd` |
| Extract Node (B2) | Works as is | May need `xz` |
| SELinux | Not used | `:z` on volumes (already set); runner fix in F4 |

Check each one:

```bash
hostname -I
cat /etc/os-release
df -h /
curl -sI https://github.com | head -1
```

### A2. Install Docker (DEV and PROD)

Use the block that matches each VM's OS.

**Ubuntu**

```bash
sudo apt remove $(dpkg --get-selections docker.io docker-compose docker-compose-v2 docker-doc docker-buildx podman-docker containerd runc | cut -f1)
sudo apt update
sudo apt install -y ca-certificates curl git unzip nano
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
sudo tee /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

**RHEL**

```bash
sudo dnf remove -y podman-docker docker docker-client docker-common docker-engine runc
sudo dnf install -y dnf-plugins-core git unzip nano
sudo dnf config-manager --add-repo https://download.docker.com/linux/rhel/docker-ce.repo
sudo dnf install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

**Both operating systems**

```bash
sudo systemctl enable --now docker
sudo usermod -aG docker $USER
exit          # log in again so the group applies
```

```bash
docker run --rm hello-world
docker compose version
```

Say: the `docker` group is equivalent to root. Give it out carefully.

### A3. Start sample applications

These stand for "other teams' applications already on the server".

**DEV VM**

```bash
docker run -d --name sample-web --restart unless-stopped -p 8081:80 nginx:alpine
docker run -d --name sample-cache --restart unless-stopped redis:alpine
docker exec sample-web sh -c 'echo "<h1>Sample app: HR Portal</h1>" > /usr/share/nginx/html/index.html'
```

**PROD VM**

```bash
docker run -d --name intranet --restart unless-stopped -p 8081:80 httpd:alpine
docker run -d --name whoami --restart unless-stopped -p 8082:80 traefik/whoami
docker run -d --name orders-cache --restart unless-stopped redis:alpine
docker exec intranet sh -c 'echo "<h1>PRODUCTION: Intranet</h1>" > /usr/local/apache2/htdocs/index.html'
```

Show:

```bash
docker ps
docker images
docker logs sample-web        # DEV
```

Open `http://DEV_IP:8081`, `http://PROD_IP:8081` and `http://PROD_IP:8082`.

Say: an **image** is the packaged template; a **container** is a running copy. `-d` runs in the background, `--name` names it, `-p 8081:80` maps VM port 8081 to container port 80. Redis has no `-p`, so it is not reachable from outside.

---

## Part B. Run the application without Docker

### B1. Copy the project to the DEV VM

From your laptop, in the folder holding the download:

```bash
scp status-board.zip youruser@DEV_IP:~
```

On the DEV VM:

```bash
unzip status-board.zip && cd status-board && ls -a
```

### B2. Install Node.js by hand

This is for x86_64 VMs.

```bash
cd ~
curl -fsSLO https://nodejs.org/dist/v26.15.1/node-v26.15.1-linux-x64.tar.xz
sudo mkdir -p /opt/node
sudo tar -xJf node-v26.15.1-linux-x64.tar.xz -C /opt/node --strip-components=1
export PATH=/opt/node/bin:$PATH
node -v && npm -v
```

On RHEL, if `tar` reports that `xz` is missing: `sudo dnf install -y xz`.

### B3. Run it

```bash
cd ~/status-board
npm ci                 # download the libraries listed in package-lock.json
npm run dev
```

Open the port if the VM has a firewall:

```bash
sudo ufw allow 3000/tcp                                                        # Ubuntu, if ufw is active
sudo firewall-cmd --permanent --add-port=3000/tcp && sudo firewall-cmd --reload  # RHEL
```

See: `http://DEV_IP:3000` shows the board, badge `development · version local`, status "Partially degraded".

### B4. Explain what the program does

| File | What it does |
|---|---|
| `index.html` | The empty page the browser loads first |
| `src/main.jsx` | Starts React and draws `App` into that page |
| `src/services.js` | The data: service name, owner, status (sample data, not live monitoring) |
| `src/status.js` | The rule: any `down` = Major outage; else any `degraded` = Partially degraded; else all operational |
| `src/App.jsx` | The page layout; reads environment and version |
| `src/styles.css` | Colours and layout |
| `src/App.test.jsx` | 4 automatic checks |
| `package.json` | Libraries and the commands `dev`, `build`, `test` |
| `package-lock.json` | Exact library versions, so every machine gets the same ones |
| `vite.config.js` | Dev server on port 3000, reachable from other machines |

Live demo: in a second SSH session, set `Monitoring` to `down` in `src/services.js`. The headline changes to "Major outage". Set it back.

Then show the other commands (stop the server with `Ctrl+C` first):

```bash
export PATH=/opt/node/bin:$PATH
npm test -- --run      # 4 pass
npm run build          # creates dist/
ls dist dist/assets
```

Say: `dist/` is all that production needs, plain HTML, CSS and JavaScript.

### B5. State the problem

"To run this I installed Node by hand, at one particular version, then the libraries. The next developer, the test machine and production all have to repeat that, and any difference can break it."

Now remove Node to prove the point:

```bash
rm -rf node_modules dist
sudo rm -rf /opt/node ~/node-v26.15.1-linux-x64.tar.xz
export PATH=${PATH#/opt/node/bin:}
hash -r
node -v                # command not found
```

---

## Part C. Put it in a container

Say: "Instead of installing on the server, we write the installation down once in a file."

### C1. `Dockerfile.dev`, line by line

| Line | Meaning |
|---|---|
| `FROM node:26-alpine` | Start from a small Linux image that already has Node 26 |
| `WORKDIR /app` | Work inside this folder in the image |
| `COPY package.json package-lock.json ./` | Copy only the library list |
| `RUN npm ci` | Install libraries while building the image |
| `COPY . .` | Copy the source code |
| `EXPOSE 3000` | Documents the port; does not publish it |
| `CMD ["npm", "run", "dev"]` | What runs when the container starts |

`.dockerignore` lists what is *not* sent into the build.

### C2. Build and run by hand

```bash
cd ~/status-board
docker build -f Dockerfile.dev -t status-board:dev .
docker run -d --name board-dev -p 3000:3000 status-board:dev
docker ps
docker logs board-dev
docker exec board-dev node -v
```

See: the same page on `http://DEV_IP:3000`, and our container next to `sample-web` and `sample-cache`. Node exists inside the container but not on the VM.

Say: the trailing `.` is the build context, the folder Docker is allowed to copy from.

**Show layer caching:** run the build again. Steps show `CACHED`. Because the library list is copied before the source, editing code does not reinstall libraries.

```bash
docker rm -f board-dev
```

---

## Part D. Develop and test in containers

### D1. Compose

Say: "Those long `docker run` options belong in a file." Open `docker-compose.yml`:

| Setting | Meaning |
|---|---|
| `name` | Project name, keeps dev and prod containers apart |
| `services: web, tests` | Two containers from the same Dockerfile |
| `ports: "3000:3000"` | VM port to container port |
| `.:/app:z` | Your source folder appears inside the container (`:z` is for SELinux) |
| `/app/node_modules` | Keeps the image's libraries from being hidden by that mapping |
| `command: ["npm","test"]` | The `tests` service runs tests instead of the server |

### D2. Develop

```bash
docker compose up --build web
```

Edit `src/services.js`, save, and watch the browser update without a rebuild.

### D3. Test (second SSH session)

```bash
cd ~/status-board
docker compose run --rm tests npm test -- --run
```

See: `Tests 4 passed`. Now change `'Major outage'` to `'Outage'` in `src/status.js`, rerun, read the failure, and undo it.

Stop with `Ctrl+C`, then `docker compose down`.

### D4. The production image

| `Dockerfile` line | Meaning |
|---|---|
| `FROM node:26-alpine AS builder` | Stage 1, named `builder` |
| `ARG VITE_APP_ENV`, `ARG VITE_APP_VERSION` | Values passed in at build time and written into the page |
| `RUN npm run build` | Produces `dist/` |
| `FROM nginx:alpine` | Stage 2 starts clean |
| `COPY nginx.conf ...` | Web server settings, including `/healthz` |
| `COPY --from=builder /app/dist ...` | Take only the built files from stage 1 |

```bash
docker compose -f docker-compose.prod.yml up -d --build --wait
curl http://localhost:8080/healthz          # ok
docker images | grep status-board           # compare sizes
docker compose -f docker-compose.prod.yml down
```

(`http://DEV_IP:8080` works while it is up.) Say: this is a rehearsal. Real production is the other VM.

---

## Part E. GitHub and GitHub Actions

### E1. Account and repository
1. Sign in to github.com (create an account and verify your email if needed).
2. Click **+** (top right) > **New repository**.
3. Name `status-board`, choose **Private**, do not add a README, .gitignore or licence.
4. Click **Create repository**.

### E2. Create a personal access token (PAT)

Say: "GitHub does not accept your password on the command line. A token is a limited, expiring password."

1. Profile picture > **Settings**.
2. Bottom of the left menu: **Developer settings**.
3. **Personal access tokens > Fine-grained tokens > Generate new token**.
4. Name: `status-board-lab`. Expiration: 30 days.
5. Resource owner: your account.
6. Repository access: **Only select repositories** > `status-board`.
7. Permissions > Repository permissions: **Contents: Read and write** and **Workflows: Read and write**. (Metadata read is added automatically.)
8. **Generate token** and copy it now. It is shown only once.

Without **Workflows**, GitHub rejects a push that contains `.github/workflows/`. Never paste the token into code, chat or slides. Do not project it in class.

### E3. Push the code (DEV VM)

```bash
cd ~/status-board
git config --global user.name  "Your Name"
git config --global user.email "you@example.com"
git config --global credential.helper 'cache --timeout=7200'   # kept in memory, 2 hours

git init -b main
git status                       # node_modules and dist are ignored via .gitignore
git add .
git commit -m "Initial status board"
git remote add origin https://github.com/YOUR_USER/status-board.git
git push -u origin main
```

At the prompt: Username = your GitHub user, Password = **the token** (nothing appears as you paste).

Say: the tests run inside our own container image, so the machine underneath matters much less.

Say: `add` chooses files, `commit` saves a snapshot locally, `push` uploads it.

### E4. Watch GitHub Actions

Open the repository > **Actions** tab > the latest run.

See: `test` runs and turns green. Open it and show the step "Show which machine this is": it is Ubuntu, even if your DEV VM is Red Hat. `deploy` shows **waiting for a runner**. That is expected, because production does not exist yet. Continue to Part F (a queued job is cancelled after 24 hours; re-run it if so).

### E5. Explain `.github/workflows/ci-cd.yml`

| Key | Meaning |
|---|---|
| `on` | When: pull request to main, or push to main |
| `permissions: contents: read` | The job's automatic token may only read code |
| `jobs.test.runs-on: ubuntu-latest` | A fresh Ubuntu machine from GitHub, discarded afterwards |
| `uses: actions/checkout@v7` | Download our code onto that machine |
| `run:` | Ordinary shell commands |
| `needs: test` | Deploy only if tests passed |
| `if:` | Deploy only for a push to main, not for pull requests |
| `runs-on: [self-hosted, linux, onprem-prod]` | Use our own PROD VM |
| `concurrency` | One production deployment at a time |
| `APP_VERSION: ${{ github.sha }}` | The commit ID becomes the version |

---

## Part F. Self-hosted runner and production

Say: "A runner is a small agent that asks GitHub: any work for me?"

### F1. Show what already runs in production

```bash
docker ps
```

`intranet`, `whoami` and `orders-cache` are running. Note their uptime; you will show they are untouched.

### F2. Create a user for the runner (PROD VM)

```bash
sudo useradd -m -s /bin/bash ghrunner
sudo usermod -aG docker ghrunner
sudo mkdir -p /opt/actions-runner
sudo chown ghrunner:ghrunner /opt/actions-runner
sudo -iu ghrunner
cd /opt/actions-runner
```

### F3. Register the runner

On GitHub: repository > **Settings > Actions > Runners > New self-hosted runner** > **Linux**, **x64**.

1. Run the commands under **Download**, but skip the `mkdir ... && cd` line.
2. Do not use their configure command as-is. Run this, with the token shown on that page:

```bash
./config.sh --url https://github.com/YOUR_USER/status-board --token REGISTRATION_TOKEN --labels onprem-prod
```

Press Enter to accept the default group, name and work folder. Then:

```bash
exit
```

This **registration token** is not your PAT. It only registers a runner and expires after one hour.

### F4. Run it as a service

```bash
cd /opt/actions-runner
sudo ./bin/installdependencies.sh
sudo ./svc.sh install ghrunner
sudo ./svc.sh start
sudo ./svc.sh status
```

RHEL only, if it fails with `203/EXEC`:

```bash
sudo chcon -t bin_t /opt/actions-runner/runsvc.sh && sudo ./svc.sh start
```

See: GitHub shows the runner **Idle**, then **Active** as it picks up the queued `deploy` job.

### F5. Verify production

```bash
docker ps
curl http://localhost:8080/healthz
```

Open `http://PROD_IP:8080`. The badge shows `production · version <commit id>`. Compare it with the commit on GitHub. The other three containers are still running with their original uptime.

Say: nobody copied a file or logged in to deploy. The push did it.

---

## Part G. Secrets

| Credential | Who creates it | Used for | Stored |
|---|---|---|---|
| Personal access token | You | `git push` from DEV | Memory cache on DEV |
| Runner registration token | GitHub page | Registering the runner once | Not kept by you |
| `GITHUB_TOKEN` | GitHub, automatically per job | Checkout inside the workflow | Nowhere; expires |
| Repository secret | You | Passwords a workflow needs | Encrypted in GitHub |

The pipeline works with no secrets. To teach them with a real use, log in to Docker Hub in the test job, which gives higher image download limits.

### G1. Create a Docker Hub token
hub.docker.com > **Account settings > Personal access tokens > Generate new token**, access **Read-only**. Copy it.

### G2. Add two repository secrets
Repository > **Settings > Secrets and variables > Actions > Secrets > New repository secret**:
- `DOCKERHUB_USERNAME`: your Docker Hub user
- `DOCKERHUB_TOKEN`: the token from G1

### G3. Use them

```bash
git checkout -b feature/docker-login
nano .github/workflows/ci-cd.yml
```

In the `test` job **only**, find these lines:

```yaml
    steps:
      - uses: actions/checkout@v7

      - name: Show which machine this is
```

and replace them with:

```yaml
    env:
      DOCKERHUB_USERNAME: ${{ secrets.DOCKERHUB_USERNAME }}
    steps:
      - uses: actions/checkout@v7

      - name: Log in to Docker Hub
        if: env.DOCKERHUB_USERNAME != ''
        uses: docker/login-action@v4
        with:
          username: ${{ env.DOCKERHUB_USERNAME }}
          password: ${{ secrets.DOCKERHUB_TOKEN }}

      - name: Show which machine this is
```

YAML is strict about spaces; do not use tabs.

```bash
git commit -am "Log in to Docker Hub in CI"
git push -u origin feature/docker-login
```

Open a pull request, check the login step (secret values appear as `***`), then merge.

---

## Part H. The full cycle

### H1. A normal change

```bash
git checkout main && git pull
git checkout -b feature/add-artifactory
nano src/services.js
```

Add inside the list:

```js
  { name: 'Artifact Repository', owner: 'Platform Team', status: 'up' },
```

```bash
git commit -am "Add artifact repository"
git push -u origin feature/add-artifactory
```

On GitHub: **Compare & pull request > Create pull request**. Only `test` runs. **Merge pull request > Confirm**. Watch `deploy`, then refresh `http://PROD_IP:8080`: new row, new version.

### H2. A broken change

```bash
git checkout main && git pull
git checkout -b feature/broken
sed -i "s/'Major outage'/'Outage'/" src/status.js
git commit -am "Break a test on purpose"
git push -u origin feature/broken
```

Open a pull request: red cross. **Close** it without merging. Production is unchanged.

```bash
git checkout main
```

Blocking the merge button requires a branch protection rule, which on private repositories needs a paid plan.

### H3. Roll back (PROD VM)

```bash
docker images status-board          # one tag per deployed commit
cd /opt/actions-runner/_work/status-board/status-board
APP_VERSION=FULL_OLD_TAG docker compose -f docker-compose.prod.yml up -d --no-build --wait
```

Refresh: the old version is back. Then fix Git with `git revert`, or the next push redeploys the bad code.

---

## Troubleshooting

| Symptom | Check |
|---|---|
| `permission denied ... docker.sock` | Log in again; for the runner, `sudo ./svc.sh stop` then `start` |
| `git push` says authentication failed | Paste the PAT, not the password; check expiry; `git credential-cache exit` |
| Push rejected mentioning `workflow` | Add the Workflows permission to the PAT |
| `deploy` stays queued | Runner offline, or label is not `onprem-prod` |
| Browser cannot reach a VM | `docker ps`, correct IP and port, network firewall |
| Port already allocated | `docker ps` and `sudo ss -ltnp` |
| Image pull fails | Proxy or Docker Hub rate limit |

## Reset after class

```bash
# PROD: cd /opt/actions-runner && sudo ./svc.sh stop && sudo ./svc.sh uninstall
# GitHub: Settings > Actions > Runners > remove the runner
docker ps -a                                   # then: docker rm -f <names you created>
# GitHub and Docker Hub: delete the lab tokens
```
