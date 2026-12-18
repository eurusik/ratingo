FROM grafana/k6:0.57.0
COPY browse.js /scripts/browse.js
ENTRYPOINT ["k6", "run", "--quiet", "--summary-trend-stats=avg,p(50),p(95),p(99),max", "/scripts/browse.js"]
