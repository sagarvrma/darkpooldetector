from pyspark.sql import SparkSession
from pyspark.sql.functions import (
    from_json, col, window, sum as spark_sum,
    avg, count, when, to_json, struct
)
from pyspark.sql.types import (
    StructType, StructField, StringType,
    DoubleType, IntegerType, TimestampType
)

TRADE_SCHEMA = StructType([
    StructField("ticker", StringType()),
    StructField("price", DoubleType()),
    StructField("volume", IntegerType()),
    StructField("trade_type", StringType()),
    StructField("timestamp", StringType()),
    StructField("exchange", StringType()),
])

def create_spark_session():
    return SparkSession.builder \
        .appName("DarkPoolDetector") \
        .config("spark.jars.packages",
                "org.apache.spark:spark-sql-kafka-0-10_2.12:3.5.1") \
        .config("spark.sql.streaming.checkpointLocation", "/tmp/checkpoint") \
        .getOrCreate()

def run():
    spark = create_spark_session()
    spark.sparkContext.setLogLevel("WARN")

    print("Spark session started reading from Kafka...")

    raw_stream = spark.readStream \
        .format("kafka") \
        .option("kafka.bootstrap.servers", "kafka:29092") \
        .option("subscribe", "market-trades") \
        .option("startingOffsets", "latest") \
        .load()

    trades = raw_stream.select(
        from_json(
            col("value").cast("string"),
            TRADE_SCHEMA
        ).alias("data")
    ).select("data.*") \
     .withColumn("timestamp", col("timestamp").cast(TimestampType()))

    windowed = trades \
        .withWatermark("timestamp", "1 minute") \
        .groupBy(
            window(col("timestamp"), "30 seconds"),
            col("ticker")
        ).agg(
            spark_sum("volume").alias("total_volume"),
            avg("price").alias("avg_price"),
            count("*").alias("trade_count")
        )

    alerts = windowed.withColumn(
        "signal",
        when(col("total_volume") > 50000, "DARK_POOL_ALERT")
        .when(col("total_volume") > 20000, "SUSPICIOUS")
        .otherwise("NORMAL")
    ).filter(col("signal") != "NORMAL")

    # write alerts to new kafka topic
    kafka_output = alerts.select(
        to_json(struct(
            col("ticker"),
            col("total_volume"),
            col("avg_price"),
            col("trade_count"),
            col("signal"),
            col("window.start").alias("window_start"),
            col("window.end").alias("window_end")
        )).alias("value")
    )

    query = kafka_output.writeStream \
        .outputMode("update") \
        .format("kafka") \
        .option("kafka.bootstrap.servers", "kafka:29092") \
        .option("topic", "dark-pool-alerts") \
        .option("checkpointLocation", "/tmp/checkpoint-alerts") \
        .start()

    print("🚨 Dark pool detection running — watching for anomalies...")
    query.awaitTermination()

if __name__ == "__main__":
    run()