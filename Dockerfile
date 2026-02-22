FROM node:18

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

# In this environment, port 3000 is required for external access.
# We've set it to 3000 to match the application configuration.
EXPOSE 3000

CMD ["npm", "start"]
