from flask import Flask, render_template

app = Flask(__name__)


# Route "/" = the home page of the website
@app.route("/")
def index():
    # Flask looks for this file inside the templates/ folder
    return render_template("index.html")


if __name__ == "__main__":
    app.run(host="0.0.0.0", debug=False, port=5004)
