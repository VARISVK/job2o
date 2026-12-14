# Running Job2O on a VPS

Job2O is a desktop app, but for 24/7 work (nightly job checks, autofill and
LinkedIn follow-ups that continue while your laptop is off) we recommend a
**paid VPS**: any Linux provider, 2 GB RAM or more, usually about ₹400–800 a
month. You pay the provider and OpenAI directly; Job2O stays free.

> Never open port 4174 to the internet. The app controls a browser and holds
> your OpenAI key. Reach it through an SSH tunnel as shown below.

## 1. Install

```bash
sudo apt update && sudo apt install -y python3 python3-venv git
git clone https://github.com/VARISVK/job2o.git
cd job2o
./install.sh            # also installs Chromium's system libraries
```

## 2. Run it as a service

```bash
sudo tee /etc/systemd/system/job2o.service >/dev/null <<UNIT
[Unit]
Description=Job2O
After=network-online.target

[Service]
User=$USER
WorkingDirectory=$PWD
ExecStart=$PWD/.venv/bin/python -m job2o --no-open
Restart=on-failure

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl enable --now job2o
```

## 3. Open it from your laptop

```bash
ssh -N -L 4174:127.0.0.1:4174 you@your-server
```

Then open http://127.0.0.1:4174/ on your laptop. Your profile and jobs are saved
in your laptop's browser, so use **Export** / import if you switch browsers.

## LinkedIn on a server

The **Set up LinkedIn** step opens a visible browser window, which a server
does not have. Do the setup once on your own computer, then copy the session:

```bash
# on your computer, after Set up LinkedIn worked there
scp -r ~/.job2o/browser-profile/linkedin you@your-server:~/.job2o/browser-profile/
scp ~/.job2o/linkedin.json you@your-server:~/.job2o/
```

On the server, assist mode needs a window too, so either use the app on your
own computer for LinkedIn, or turn on auto-send with **Run auto-send in the
background** in Settings (read the LinkedIn warning in the README first).
Job applications work fully on a server, because the live browser is streamed
into the page.
